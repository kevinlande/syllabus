// The OAuth client ID of the "LibLande" Google Cloud project (Linden's; Vita and Syllabus share it).
// It isn't secret: Google only accepts it from the JavaScript origins listed in that project, so
// http://localhost:8793 and https://kevinlande.github.io must be among them.
window.SYLLABUS_CONFIG = {
  clientId: '789682218462-98mjugngb46ttd01ucp9dcj71ufspjgn.apps.googleusercontent.com',
  pickerKey: 'AIzaSyCJ4i0w4SpEo6DS9Y9OjMUWgPYzeUIIg7g',
  // Linden's Dropbox app (whole Dropbox, no secret), for the same reason: the Linden library is
  // read with it. Among its redirect URIs must be http://localhost:8793/ and
  // https://kevinlande.github.io/syllabus/.
  dropboxKey: 'zbliw00bvrvh5du',
  // false: offered only in a browser that has opened Syllabus with ?dropbox. true: offered to everyone.
  dropboxOpen: false,
};
