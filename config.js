// Réglages de la page.
// facteur : l'adresse du facteur (Cloudflare Worker) qui enregistre les réponses dans Grist.
//           Laissez vide ("") pour tester sans enregistrement : les réponses restent alors
//           seulement dans le navigateur.
window.CONFIG = {
  facteur: ""
};
