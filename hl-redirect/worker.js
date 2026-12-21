// Stuurt hl.vandonselaar.nl door naar de infopagina.
const DOEL = "https://jobvandonselaar.github.io/aanmeldkiosk/info/";

export default {
  fetch() {
    return Response.redirect(DOEL, 302);
  },
};
