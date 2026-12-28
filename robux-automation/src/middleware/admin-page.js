const path = require('path');
const { htmlPages } = require('./security-headers');

// The dashboard page itself. Served only to a signed-in admin: anyone else is
// sent to the sign-in page before a single line of it leaves the server. It
// lives in views/, not public/, so no static file layer can hand it out.
//
// The data was never in this page. Every /admin route checks the session again.
function registerAdminPage(app, requireAdminPage) {
  const page = htmlPages(path.join(__dirname, '../../views'), path.join(__dirname, '../../public'));
  app.get(['/admin', '/admin.html'], requireAdminPage, (req, res, next) => {
    // Not kept by the browser either, so Back after signing out shows nothing.
    page.send(path.join(__dirname, '../../views/admin.html'), res, next, 'no-store');
  });
}

module.exports = { registerAdminPage };
