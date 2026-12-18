// Appel à l'API Gemini, partagé par les fonctions qui s'en servent
// (`suggestions`, `place-reviews`, `place-guide`, `day-plan`).
//
// La clé vit dans le secret Supabase GEMINI_API_KEY, jamais dans le dépôt ni
// dans le bundle. Depuis 2026 c'est une « auth key » liée à un compte de
// service, mais côté appel rien ne change : une chaîne dans `x-goog-api-key`,
// sans échange de jeton OAuth.

// Modèles essayés dans l'ordre, surchargeables par un secret : les noms de
// modèles Gemini changent plus vite qu'on ne redéploie une fonction, et Google
// coupe les anciens sans préavis utile — `gemini-2.0-flash`, le premier défaut
// de ce projet, répondait déjà « no longer available » le jour de sa mise en
// service. Un second nom en repli transforme cette coupure en simple perte de
// qualité au lieu d'une panne. Le secret GEMINI_MODEL, lui, est un choix
// explicite : on ne lui cherche pas de remplaçant.
//
// Août 2026 : les journaux de la fonction ont montré DEUX pannes distinctes, et
// non une seule. `gemini-2.5-flash`, le repli, rendait un 404 « no longer
// available to new users. Please update your code to use models/gemini-3.6-flash »
// — Google y nomme lui-même son remplaçant, qui prend donc la tête. Et
// `gemini-3.5-flash` rendait un 503 « experiencing high demand » : celui-là
// EXISTE toujours, il était seulement saturé, d'où sa place de repli.
//
// Le 2.5 est retiré plutôt que relégué au bout : mort pour ce projet, il ne
// coûtait pas qu'un aller-retour inutile. Son 404 écrasait, dans le message
// remonté à l'écran, le 503 pourtant plus juste du modèle principal — le
// lecteur voyait « modèle supprimé » là où « réessayez » était la bonne
// conduite, puisque seul le dernier échec de la boucle est rapporté.
//
// Décembre 2026 : une troisième sorte de panne. `gemini-3.6-flash` et
// `gemini-3.5-flash` ne répondaient plus DU TOUT — ni 503 ni 404, une requête
// pendue au-delà de 45 s, y compris pour « Réponds juste OK » — tandis que
// `gemini-3.5-flash-lite`, avec la même clé, répondait en moins de 3 s. Un
// silence ne se distingue d'un modèle lent qu'au bout du délai : en série, la
// liste coûtait 2 × 25 s avant tout repli, soit une panne de fait. D'où le
// modèle « lite » en dernier recours, et le relais en parallèle plus bas.
export const MODELES_DEFAUT = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"];

// Statuts qui décrivent l'état du modèle, non la demande : un autre modèle a de
// vraies chances de répondre.
const TRANSITOIRE = new Set([500, 502, 503, 504]);

// Borne par appel. Assez large pour un modèle lent, assez courte pour que la
// liste entière rende la main avant que la passerelle ne coupe.
// Un appelant qui fait écrire nettement plus long — une journée entière plutôt
// que six lignes — peut l'élargir par `delaiMs`, à condition que
// (modèles − 1) × relais + délai tienne encore sous les 150 s d'inactivité au-delà
// desquelles la passerelle Supabase répond 504.
const DELAI_MAX_MS = 25000;

// Relais : un modèle resté muet passé cette part du délai n'est pas abandonné,
// mais le suivant part EN PARALLÈLE, et la première réponse valable l'emporte.
// Un modèle pendu ne coûte plus que le relais au lieu du délai complet, et un
// modèle seulement lent garde ses chances jusqu'au bout. Proportionnel au délai
// de l'appelant : une journée entière s'écrit plus lentement que six lignes, et
// un relais trop court ferait gagner le modèle « lite » à chaque fois.
const PART_RELAIS = 0.25;

export type EchecGemini = { error: string; status: number; detail: string };

type Issue = { ok: Response } | { echec: { status: number; detail: string } };

// Essaie les modèles dans l'ordre, en relais. Deux familles d'échec font passer
// au modèle SUIVANT sans attendre le relais :
//   • 404 — le modèle a été retiré ;
//   • 503 / 500 / 502 / 504, ou aucune réponse dans le délai — la capacité de
//     CE modèle, pas la validité de la demande. « This model is currently
//     experiencing high demand » a mis l'écran Suggestions IA à l'arrêt en
//     production : le repli ne jouait alors que sur un 404, et une saturation
//     passagère devenait une panne.
// Tout le reste — clé refusée, quota du compte, demande invalide — échouerait à
// l'identique sur le modèle suivant : on coupe tout et on le dit, plutôt que de
// doubler la latence d'un échec certain.
//
// Une seule passe, et non deux : Google met parfois plus de vingt secondes à
// prononcer son 503, si bien qu'insister ferait attendre une minute pour rien.
// Si tous échouent, l'écran le dit — relancer est alors le geste de
// l'utilisateur, en un toucher.
export function appelleEnRelais(
  modeles: string[],
  cle: string,
  corps: string,
  delaiMs: number,
  relaisMs = Math.round(delaiMs * PART_RELAIS),
): Promise<Issue> {
  const controles = modeles.map(() => new AbortController());

  const essaie = async (modele: string, arret: AbortSignal): Promise<Issue> => {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": cle },
          body: corps,
          // Sans cette borne, un appel qui ne revient pas laisse la passerelle
          // Supabase couper la requête : le client reçoit alors une erreur sans
          // corps lisible, et n'affiche qu'un « recherche impossible » muet.
          signal: AbortSignal.any([arret, AbortSignal.timeout(delaiMs)]),
        },
      );
      if (r.ok) return { ok: r };
      const detail = (await r.text()).slice(0, 300);
      // Journalisé : le corps part au client, mais une trace côté serveur évite
      // d'avoir à reproduire l'erreur pour la lire — un modèle renommé, une clé
      // mal restreinte ou un crédit épuisé se diagnostiquent d'un coup d'œil.
      console.error(`gemini: ${r.status} sur ${modele} — ${detail}`);
      return { echec: { status: r.status, detail } };
    } catch (e) {
      // Coupé parce qu'un autre modèle a déjà tranché : rien à signaler.
      if (arret.aborted) return { echec: { status: 0, detail: "abandonné" } };
      const expire = String(e).includes("Timeout") || String(e).includes("timed out");
      console.error(`gemini: appel interrompu sur ${modele} — ${String(e).slice(0, 200)}`);
      // Un modèle muet est traité comme saturé (504), donc relayé.
      return { echec: { status: expire ? 504 : 0, detail: String(e).slice(0, 300) } };
    }
  };

  return new Promise<Issue>((fin) => {
    let lances = 0;
    let finis = 0;
    let regle = false;
    let minuterie: ReturnType<typeof setTimeout> | undefined;

    const conclus = (issue: Issue, gagnant: number) => {
      if (regle) return;
      regle = true;
      clearTimeout(minuterie);
      // Les AUTRES appels encore en vol sont coupés : leur réponse ne servirait
      // plus, et chaque jeton généré se paie. Jamais celui qui a tranché : son
      // corps n'est pas encore lu, et le couper ferait échouer `res.json()`.
      controles.forEach((c, i) => { if (i !== gagnant) c.abort(); });
      fin(issue);
    };

    const lance = () => {
      if (regle || lances >= modeles.length) return;
      const i = lances++;
      clearTimeout(minuterie);
      if (lances < modeles.length) minuterie = setTimeout(lance, relaisMs);
      essaie(modeles[i], controles[i].signal).then((issue) => {
        finis++;
        if (regle) return;
        if ("ok" in issue) return conclus(issue, i);
        const st = issue.echec.status;
        if (st !== 0 && st !== 404 && !TRANSITOIRE.has(st)) return conclus(issue, i);
        // Seul le dernier échec remonte : quand tous ont échoué, c'est celui du
        // dernier modèle à avoir rendu la main.
        if (lances < modeles.length) lance();
        else if (finis === lances) conclus(issue, i);
      });
    };

    lance();
  });
}

// Renvoie l'objet JSON produit par le modèle, ou un échec descriptible.
// `schema` contraint la sortie (responseSchema) : rien à analyser à la main, et
// pas de texte d'accompagnement à retirer.
export async function demandeJson(
  { cle, consigne, prompt, schema, temperature = 0.7, delaiMs = DELAI_MAX_MS }: {
    cle: string;
    consigne: string;
    prompt: string;
    schema: unknown;
    temperature?: number;
    delaiMs?: number;
  },
): Promise<{ objet: unknown } | { echec: EchecGemini }> {
  const choisi = Deno.env.get("GEMINI_MODEL");
  const modeles = choisi ? [choisi] : MODELES_DEFAUT;

  const corps = JSON.stringify({
    systemInstruction: { parts: [{ text: consigne }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: schema,
      temperature,
    },
  });

  const issue = await appelleEnRelais(modeles, cle, corps, delaiMs);
  const res = "ok" in issue ? issue.ok : null;
  const echec = "echec" in issue ? issue.echec : null;
  if (!res) {
    const st = echec?.status ?? 0;
    return {
      echec: {
        // Un message distinct : « refusé » invite à corriger la demande, ce qui
        // n'a aucun sens face à une saturation où il n'y a qu'à réessayer.
        error: TRANSITOIRE.has(st)
          ? "Gemini est momentanément saturé — réessayez dans un instant"
          : "Gemini a refusé la demande",
        status: st,
        // Face à une saturation, le détail est le pavé JSON de Google : il n'a
        // rien à apprendre à l'utilisateur, dont le seul geste utile est de
        // relancer. Il reste entier dans le journal de la fonction.
        detail: TRANSITOIRE.has(st) ? "" : (echec?.detail ?? "aucun modèle disponible"),
      },
    };
  }

  const data = await res.json();
  const texte = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof texte !== "string") {
    // Réponse vide : le plus souvent un filtrage de sécurité côté Gemini.
    const raison = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || "réponse vide";
    console.error(`gemini: pas de texte exploitable — ${raison}`);
    return { echec: { error: "aucune réponse", status: 200, detail: String(raison) } };
  }

  try {
    return { objet: JSON.parse(texte) };
  } catch {
    console.error(`gemini: JSON illisible — ${texte.slice(0, 200)}`);
    return { echec: { error: "réponse illisible", status: 200, detail: texte.slice(0, 120) } };
  }
}
