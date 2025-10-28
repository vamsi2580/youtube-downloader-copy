document.getElementById('getInfoBtn').addEventListener('click', getInfo);

async function getInfo() {
  const url = document.getElementById('url').value.trim();
  if (!url) return alert('Please enter a YouTube URL');

  document.getElementById('loader').style.display = 'block';
  document.getElementById('info').innerHTML = '';
  document.getElementById('formats').innerHTML = '';

  try {
    const res = await fetch('/info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });

    const data = await res.json();
    document.getElementById('loader').style.display = 'none';

    if (data.error) {
      return alert('Error: ' + data.error);
    }

    // --- show basic video info ---
    document.getElementById('info').innerHTML = `
      <h3>${data.title}</h3>
      <p>By: ${data.uploader}</p>
      <p>Views: ${data.view_count}</p>
      <img src="${data.thumbnails?.slice(-1)[0]?.url || ''}" width="320">
    `;

    // --- add filesize info in MB ---
    let options = data.formats
      .filter(f => f.vcodec !== 'none') // only include video-containing formats
    .map(f => `<option value="${f.format_id}">
  ${f.format} (${f.ext || ''}) - ${f.filesize ? (f.filesize/1048576).toFixed(2)+' MB' : 'Unknown size'}
</option>`)

      .join('');

    const formatsDiv = document.getElementById('formats');
    formatsDiv.innerHTML = `
      <select id="formatSelect">${options}</select>
      <button id="downloadBtn">Download</button>
    `;

    document.getElementById('downloadBtn').addEventListener('click', () => {
      const format = document.getElementById('formatSelect').value;
      const downloadUrl = `/download?url=${encodeURIComponent(url)}&format=${format}`;
      window.location.href = downloadUrl;
    });
  } catch (err) {
    document.getElementById('loader').style.display = 'none';
    alert('Failed to fetch info: ' + err.message);
  }
}
