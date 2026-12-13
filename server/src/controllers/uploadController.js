// server/src/controllers/uploadController.js

const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_SECRET_KEY
});

const FOLDERS = {
  apparel: 'globallimos_apparel',
  seatcover: 'globallimos_seatcovers',
  wrap: 'globallimos_wraps',
};
// unknown or missing values fall back to apparel
const folderFor = (req) => FOLDERS[req.query.kind] || FOLDERS.apparel;

const streamUpload = (buffer, folder) => new Promise((resolve, reject) => {
  const stream = cloudinary.uploader.upload_stream(
    {
      folder,
      resource_type: 'image',
      transformation: [{ width: 2000, height: 2000, crop: 'limit', quality: 'auto' }],
    },
    (err, result) => (err ? reject(err) : resolve(result))
  );
  stream.end(buffer);
});

exports.uploadApparelLogo = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image data received.' });
    }

    const uploadResponse = await streamUpload(req.file.buffer, folderFor(req));
    res.status(200).json({ success: true, url: uploadResponse.secure_url });

  } catch (error) {
    console.error('Cloudinary Upload error:', error);
    res.status(500).json({ success: false, message: 'Upload failed.' });
  }
};

exports.signApparelLogoUpload = (req, res) => {
  try {
    const timestamp = Math.round(Date.now() / 1000);
    const folder = folderFor(req);
    const signature = cloudinary.utils.api_sign_request({ folder, timestamp }, process.env.CLOUDINARY_SECRET_KEY);
    res.json({ success: true, cloudName: process.env.CLOUDINARY_CLOUD_NAME, apiKey: process.env.CLOUDINARY_API_KEY, timestamp, folder, signature });
  } catch (err) {
    console.error('Sign error:', err);
    res.status(500).json({ success: false, message: 'Could not start upload.' });
  }
};