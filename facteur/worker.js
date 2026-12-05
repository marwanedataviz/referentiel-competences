/**
 * Le « facteur » : reçoit une réponse depuis la page et l'écrit dans Grist.
 * À déployer comme Cloudflare Worker.
 *
 * Secrets / variables à créer dans Cloudflare (Settings → Variables and Secrets) :
 *   GRIST_SERVER    ex. https://grist.numerique.gouv.fr
 *   GRIST_DOC_ID    identifiant du document Grist
 *   GRIST_API_KEY   clé API du compte dédié au facteur   (type « Secret »)
 *   ORIGINE         adresse de la page autorisée, ex. https://moncompte.github.io
 *                   (plusieurs adresses possibles, séparées par des virgules)
 * Facultatif :
 *   GRIST_TABLE     nom de la table des réponses (défaut : Reponses)
 *
 * Ce que fait le facteur, et rien d'autre :
 *   ajouter OU mettre à jour UNE ligne de la table Reponses,
 *   repérée par la personne + la ligne du référentiel.
 */

const REPONSES_AUTORISEES = ["Maîtrisé", "À apprendre", "Question", ""];

export default {
  async fetch(request, env) {
    const origines = (env.ORIGINE || "").split(",").map(s => s.trim()).filter(Boolean);
    const origine = request.headers.get("Origin") || "";
    const autorisee = origines.includes(origine);
    const cors = {
      "Access-Control-Allow-Origin": autorisee ? origine : origines[0] || "null",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    const repondre = (statut, message) =>
      new Response(JSON.stringify({ ok: statut < 300, message }), {
        status: statut, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
      });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return repondre(405, "Méthode non autorisée");
    if (!autorisee) return repondre(403, "Origine non autorisée");

    // --- lecture et contrôle de ce qui arrive
    const brut = await request.text();
    if (brut.length > 4000) return repondre(413, "Message trop long");
    let d;
    try { d = JSON.parse(brut); } catch { return repondre(400, "JSON invalide"); }

    const propre = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
    const prenom = propre(d.prenom, 60);
    const nom = propre(d.nom, 60);
    const ligne = Number(d.ligne);
    const reponse = String(d.reponse ?? "");
    const remarque = String(d.remarque ?? "").trim().slice(0, 1000);

    if (!prenom || !nom) return repondre(400, "Prénom et nom obligatoires");
    if (!Number.isInteger(ligne) || ligne < 1 || ligne > 1000000) return repondre(400, "Ligne invalide");
    if (!REPONSES_AUTORISEES.includes(reponse)) return repondre(400, "Réponse invalide");

    // Clé de la personne : sans accents, sans majuscules, espaces simples.
    const personne = `${prenom} ${nom}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

    // --- écriture dans Grist : ajoute la ligne, ou la met à jour si elle existe déjà
    const table = env.GRIST_TABLE || "Reponses";
    const url = `${env.GRIST_SERVER.replace(/\/$/, "")}/api/docs/${env.GRIST_DOC_ID}/tables/${table}/records`;
    const corps = {
      records: [{
        require: { Personne: personne, Ligne: ligne },
        fields: {
          Prenom: prenom,
          Nom: nom,
          Reponse: reponse,
          Remarque: reponse === "Question" ? remarque : "",
          Modifie_le: Math.round(Date.now() / 1000),
        },
      }],
    };
    let rep;
    try {
      rep = await fetch(url, {
        method: "PUT",
        headers: { "Authorization": `Bearer ${env.GRIST_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify(corps),
      });
    } catch (e) {
      return repondre(502, "Grist injoignable");
    }
    if (!rep.ok) {
      // Le détail reste dans les journaux Cloudflare, pas dans la réponse publique.
      console.log("Erreur Grist", rep.status, await rep.text());
      return repondre(502, "Grist a refusé l'enregistrement");
    }
    return repondre(200, "Enregistré");
  },
};
