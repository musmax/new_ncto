/**
 * Wraps the given email content in a standard, minimalist NCTO layout.
 *
 * @param {string} content - The main body content of the email (HTML or plain text).
 *                           Newlines in plain text will be converted to <br> if needed,
 *                           or you can pass pre-formatted HTML.
 * @returns {string} The full HTML string of the email.
 */
const wrapEmailContent = (content) => {
    // Convert simple newlines to <br> tags if the content doesn't already contain block HTML tags
    const formattedContent = content.includes('<') && content.includes('>')
        ? content
        : content.replace(/\n/g, '<br>');

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>NCTO Notification</title>
  <style>
    /* Reset styles */
    body, p, h1, h2, h3, h4, h5, h6 { margin: 0; padding: 0; }
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    
    /* Core styles */
    body {
      background-color: #f4f5f7;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #333333;
      line-height: 1.6;
      margin: 0;
      padding: 0;
    }
    .wrapper {
      width: 100%;
      table-layout: fixed;
      background-color: #f4f5f7;
      padding: 40px 0;
    }
    .main-table {
      width: 100%;
      max-width: 600px;
      margin: 0 auto;
      background-color: #ffffff;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0,0,0,0.05);
    }
    .header {
      text-align: center;
      padding: 40px 20px 20px;
    }
    .header h1 {
      color: #28a745;
      font-size: 28px;
      font-weight: 700;
      letter-spacing: 1px;
      margin: 0;
    }
    .content {
      padding: 20px 40px;
      color: #4a4a4a;
      font-size: 16px;
    }
    .content a {
      color: #28a745;
      text-decoration: none;
      font-weight: 500;
    }
    .content a:hover {
      text-decoration: underline;
    }
    .footer {
      text-align: center;
      padding: 30px 20px 40px;
      color: #888888;
      font-size: 12px;
    }
    
    /* Utility class for buttons */
    .btn {
      display: inline-block;
      padding: 12px 24px;
      background-color: #28a745;
      color: #ffffff !important;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 600;
      margin-top: 20px;
      margin-bottom: 10px;
    }
    
    /* Responsive styles */
    @media screen and (max-width: 600px) {
      .main-table { width: 100% !important; border-radius: 0 !important; }
      .wrapper { padding: 0 !important; }
      .content { padding: 20px !important; }
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <table class="main-table" border="0" cellpadding="0" cellspacing="0" role="presentation">
      <tr>
        <td class="header">
          <h1>NCTO</h1>
        </td>
      </tr>
      <tr>
        <td class="content">
          ${formattedContent}
        </td>
      </tr>
      <tr>
        <td class="footer">
          &copy; 2026 NCTO. All rights reserved.
        </td>
      </tr>
    </table>
  </div>
</body>
</html>
  `;
};

module.exports = { wrapEmailContent };
