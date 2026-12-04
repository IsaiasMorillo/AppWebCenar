const transporter = require("../config/mailer");
const { appUrl } = require("../config/env");

const send = (to, subject, html, text) =>
  transporter.sendMail({
    from: `"AppCenar" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html,
    text,
  });

exports.sendActivationEmail = (email, token) => {
  const link = `${appUrl}/activate/${token}`;
  return send(
    email,
    "Activa tu cuenta en AppCenar",
    `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Activa tu cuenta en AppCenar</title></head>
<body style="margin:0;padding:0;background-color:#f2eef8;color:#292333;font-family:Arial,Helvetica,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">Un paso más y tu cuenta estará lista. Confirma tu correo para empezar a usar AppCenar.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f2eef8;">
    <tr><td align="center" style="padding:36px 16px;">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
        <tr><td style="padding:0 8px 24px;">
          <span style="color:#42245b;font-size:32px;font-weight:700;letter-spacing:-1.5px;">appcenar<span style="color:#a65a00;">.</span></span>
        </td></tr>
        <tr><td style="background-color:#ffffff;border:1px solid #e9e5ed;border-radius:20px;overflow:hidden;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr><td style="background-color:#42245b;padding:32px 28px;">
              <p style="margin:0 0 16px;color:#ffe0a8;font-size:14px;line-height:1.5;">Lo bueno llega a casa.</p>
              <h1 style="margin:0;color:#ffffff;font-size:34px;line-height:1.15;letter-spacing:-1px;">Ya casi estás dentro.</h1>
            </td></tr>
            <tr><td style="padding:32px 28px;">
              <h2 style="margin:0 0 16px;color:#42245b;font-size:23px;line-height:1.3;">Bienvenido a AppCenar.</h2>
              <p style="margin:0 0 26px;color:#62566e;font-size:16px;line-height:1.7;">Confirma tu correo para activar tu cuenta y comenzar a usar AppCenar.</p>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr><td align="center" bgcolor="#42245b" style="background-color:#42245b;border-radius:10px;">
                  <a href="${link}" style="display:inline-block;padding:17px 26px;border:1px solid #42245b;border-radius:10px;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;line-height:1.3;">Activar mi cuenta</a>
                </td></tr>
              </table>
              <p style="margin:24px 0;color:#736c7e;font-size:13px;line-height:1.6;">Este enlace solo puede utilizarse una vez. Al activar tu cuenta, ya podrás iniciar sesión.</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr><td style="padding-top:22px;border-top:1px solid #e9e5ed;">
                  <p style="margin:0 0 10px;color:#736c7e;font-size:13px;line-height:1.6;">Si el botón no funciona, copia y pega este enlace completo en tu navegador:</p>
                  <p style="margin:0;font-size:12px;line-height:1.7;word-break:break-all;overflow-wrap:anywhere;"><a href="${link}" style="color:#42245b;text-decoration:underline;word-break:break-all;">${link}</a></p>
                </td></tr>
              </table>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:24px 8px 0;">
          <p style="margin:0 0 10px;color:#736c7e;font-size:12px;line-height:1.7;">Si no creaste una cuenta en AppCenar, puedes ignorar este correo.</p>
          <p style="margin:0;color:#42245b;font-size:12px;font-weight:700;line-height:1.7;">AppCenar. Tu día, un poco más fácil.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
    `Bienvenido a AppCenar.\n\nConfirma tu correo para activar tu cuenta:\n${link}\n\nEste enlace solo puede utilizarse una vez. Al activar tu cuenta, ya podrás iniciar sesión.\n\nSi no creaste una cuenta en AppCenar, puedes ignorar este correo.`
  );
};

exports.sendResetEmail = (email, token) => {
  const link = `${appUrl}/reset-password/${token}`;
  return send(
    email,
    "Restablece tu contraseña en AppCenar",
    `<h2>Restablecer contraseña</h2>
     <p>Haz clic en el siguiente enlace para crear una nueva contraseña. El enlace expira en 1 hora:</p>
     <p><a href="${link}">Cambiar mi contraseña</a></p>`
  );
};
