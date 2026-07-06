const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '..', '..', 'uploads', 'approved-payment');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `approved-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const uploadApprovedPayment = multer({
  storage,
  limits: {
    fileSize: 500 * 1024 * 1024,
  },
});

module.exports = uploadApprovedPayment;
