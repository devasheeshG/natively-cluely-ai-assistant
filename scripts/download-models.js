const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const https = require('https');

// OPTIONAL assets (review#9): verified with a WARNING, never a failure — the
// runtime degrades without them. The packaged-release gate
// (verify-packaged-local-assets.mjs) is the one place they stay REQUIRED.
const OPTIONAL_MODEL_FILES = [
    'pipecat-ai/smart-turn-v3/smart-turn-v3.1-cpu.onnx',
];

/** Plain HTTPS download with redirects, to a temp path, then sha256-verified rename. */
function downloadVerified(url, dest, expectedSha256, expectedBytes) {
    return new Promise((resolve, reject) => {
        const tmp = dest + '.part';
        const get = (u, redirects) => {
            https.get(u, { headers: { 'User-Agent': 'natively-download-models' } }, (res) => {
                if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 5) {
                    res.resume();
                    return get(new URL(res.headers.location, u).toString(), redirects + 1);
                }
                if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode} for ${u}`)); }
                const hash = crypto.createHash('sha256');
                const out = fs.createWriteStream(tmp);
                let bytes = 0;
                res.on('data', (c) => { hash.update(c); bytes += c.length; });
                res.pipe(out);
                out.on('finish', () => {
                    const digest = hash.digest('hex');
                    if (digest !== expectedSha256) { fs.rmSync(tmp, { force: true }); return reject(new Error(`sha256 mismatch for ${dest}: ${digest} != ${expectedSha256}`)); }
                    if (expectedBytes && bytes !== expectedBytes) { fs.rmSync(tmp, { force: true }); return reject(new Error(`size mismatch for ${dest}: ${bytes} != ${expectedBytes}`)); }
                    fs.renameSync(tmp, dest);
                    resolve();
                });
                out.on('error', reject);
            }).on('error', reject);
        };
        get(url, 0);
    });
}

function sha256File(file) {
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** Smart Turn v3.1: manifest-driven, idempotent (skips when the on-disk hash already matches). */
async function downloadSmartTurn(modelsDir) {
    const dir = path.join(modelsDir, 'pipecat-ai', 'smart-turn-v3');
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const dest = path.join(dir, manifest.file);
    if (fs.existsSync(dest) && sha256File(dest) === manifest.sha256) {
        console.log('[download-models] smart-turn-v3.1 already present (sha256 OK).');
        return;
    }
    console.log(`[download-models] Downloading ${manifest.model}/${manifest.file} (${(manifest.bytes / 1e6).toFixed(1)} MB, ${manifest.license})...`);
    await downloadVerified(manifest.url, dest, manifest.sha256, manifest.bytes);
    console.log('[download-models] smart-turn-v3.1 downloaded and sha256-verified.');
}

function verifyModels() {
    const modelsDir = path.join(__dirname, '../resources/models');
    for (const rel of OPTIONAL_MODEL_FILES) {
        const full = path.join(modelsDir, rel);
        let ok = false;
        try { ok = fs.existsSync(full) && fs.statSync(full).size > 0; } catch { ok = false; }
        if (!ok) console.warn(`[download-models] optional asset missing (feature degrades gracefully): ${rel}`);
    }
}

async function downloadModels() {
    const modelsDir = path.join(__dirname, '../resources/models');
    try {
        await downloadSmartTurn(modelsDir);
    } catch (error) {
        console.warn('[download-models] Smart Turn unavailable; audio uses deterministic endpointing:', error.message);
    }
}

if (process.argv.includes('--verify')) {
    // Check local assets without downloading anything.
    verifyModels();
} else {
    downloadModels().catch((e) => {
        console.error('[download-models] Fatal error:', e);
        process.exit(1);
    });
}

