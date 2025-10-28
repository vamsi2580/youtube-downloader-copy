const express = require('express');
const bodyParser = require('body-parser');
const helmet = require('helmet');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(helmet());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

const YTDLP_BIN = 'yt-dlp'; // adjust path if needed

// ensure downloads folder exists
// ensure downloads folder exists
const downloadsDir = path.join(__dirname, 'downloads');
if (!fs.existsSync(downloadsDir)) fs.mkdirSync(downloadsDir);


function sanitizeFilename(name) {
  return name.replace(/[^a-zA-Z0-9 ._-]/g, '').trim();
}

// ---------- GET VIDEO INFO ----------
app.post('/info', async (req, res) => {
  const url = req.body?.url;
  if (!url) return res.status(400).json({ error: 'Missing URL' });

  const proc = spawn(YTDLP_BIN, ['-j', '--no-playlist', url]);
  let out = '', err = '';
  proc.stdout.on('data', d => out += d.toString());
  proc.stderr.on('data', d => err += d.toString());

  proc.on('close', (code) => {
    if (code !== 0) {
      return res.status(500).json({ error: 'yt-dlp error', details: err || out });
    }
    try {
      const info = JSON.parse(out);
      const trimmed = {
        id: info.id,
        title: info.title,
        uploader: info.uploader,
        duration: info.duration,
        view_count: info.view_count,
        thumbnails: info.thumbnails,
        formats: info.formats?.map(f => ({
          format_id: f.format_id,
          ext: f.ext,
          format: f.format,
          filesize: f.filesize || null,
          width: f.width || null,
          height: f.height || null,
          acodec: f.acodec,
          vcodec: f.vcodec
        })) || []
      };
      res.json(trimmed);
    } catch (e) {
      res.status(500).json({ error: 'Failed to parse yt-dlp output', raw: out.slice(0,1000) });
    }
  });
});

// ---------- DOWNLOAD ROUTE ----------
app.get('/download', (req, res) => {
  const url = req.query.url;
  const format = req.query.format || 'best';
  if (!url) return res.status(400).send('Missing URL');

  const meta = spawn(YTDLP_BIN, ['-j', '--no-playlist', url]);
  let out = '', err = '';
  meta.stdout.on('data', d => out += d.toString());
  meta.stderr.on('data', d => err += d.toString());

  meta.on('close', (code) => {
    if (code !== 0) {
      return res.status(500).send('yt-dlp metadata error: ' + (err || out));
    }

    let info;
    try {
      info = JSON.parse(out);
    } catch {
      return res.status(500).send('Failed to parse metadata');
    }

    const title = sanitizeFilename(info.title || ('video-' + info.id));
    const tempFile = path.join(downloadsDir, `${title}.mp4`);

    const args = [
      '-f', `${format}+bestaudio/best`,
      '--merge-output-format', 'mp4',
      '--no-playlist',
      '-o', tempFile,
      url
    ];

    const dl = spawn(YTDLP_BIN, args, { stdio: 'pipe' });

    dl.stderr.on('data', d => console.log('[yt-dlp]', d.toString()));

    dl.on('close', (code) => {
      if (code !== 0) {
        console.error('yt-dlp exited with code', code);
        return res.status(500).send('Download failed');
      }

      res.download(tempFile, `${title}.mp4`, (err) => {
        if (err) console.error('Send error', err);
        fs.unlink(tempFile, () => {}); // delete temp file after send
      });
    });
  });
});



const PORT = 3000;
app.listen(PORT, () => console.log(`✅ Local downloader running at http://localhost:${PORT}`));

// // ---------- DOWNLOAD ROUTE (STREAMING) ----------
// app.get('/download', (req, res) => {
//   const url = req.query.url;
//   const format = req.query.format || 'best';
//   if (!url) return res.status(400).send('Missing URL');

//   // sanitize title later after metadata
//   const args = [
//     '-f', `${format}+bestaudio/best`,
//     '--merge-output-format', 'mp4',
//     '--no-playlist',
//     '-o', '-', // <-- output to stdout, stream directly
//     url
//   ];

//   const dl = spawn(YTDLP_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });

//   // Set headers before streaming
//   res.setHeader('Content-Disposition', 'attachment; filename="video.mp4"');
//   res.setHeader('Content-Type', 'video/mp4');

//   dl.stdout.pipe(res);

//   dl.stderr.on('data', (d) => console.log('[yt-dlp]', d.toString()));

//   dl.on('close', (code) => {
//     if (code !== 0) {
//       console.error('yt-dlp exited with code', code);
//       if (!res.headersSent) {
//         res.status(500).send('Download failed');
//       } else {
//         res.end();
//       }
//     }
//   });
// });

