import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { api } from '../api.js';
import { Alert, Flags } from '../components/ui.jsx';

function Scanner({ onScan }) {
  useEffect(() => {
    const scanner = new Html5Qrcode('qr-reader');
    let done = false;
    scanner
      .start({ facingMode: 'environment' }, { fps: 10, qrbox: 240 }, (text) => {
        if (done) return;
        done = true;
        onScan(text);
      }, () => {})
      .catch((e) => console.error('Camera error:', e));
    return () => {
      scanner.stop().then(() => scanner.clear()).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div id="qr-reader" style={{ width: '100%', maxWidth: 360 }} />;
}

export default function Pickup() {
  const [mode, setMode] = useState('code');
  const [scanning, setScanning] = useState(false);
  const [trackingId, setTrackingId] = useState('');
  const [code, setCode] = useState('');
  const [other, setOther] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');

  // keep latest "collected by someone else" values available to the scanner callback
  const opts = useRef({});
  opts.current = { other, name };

  async function verify(payload) {
    setErr('');
    setResult(null);
    setBusy(true);
    try {
      const extra = opts.current.other ? { collectedByRecipient: false, collectedByName: opts.current.name } : {};
      const d = await api('/packages/verify-pickup', { method: 'POST', body: { ...payload, ...extra } });
      setResult(d.package);
      setCode('');
      setTrackingId('');
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e) => {
    e.preventDefault();
    verify({ trackingId: trackingId.trim(), code: code.trim() });
  };

  const onScan = (text) => {
    setScanning(false);
    verify({ qrPayload: text });
  };

  return (
    <div className="narrow">
      <h2>Pickup verification</h2>
      <div className="card">
        <div className="tabs">
          <button className={mode === 'code' ? 'on' : ''} onClick={() => { setMode('code'); setScanning(false); }}>Enter code</button>
          <button className={mode === 'scan' ? 'on' : ''} onClick={() => setMode('scan')}>Scan QR</button>
        </div>

        <label className="check">
          <input type="checkbox" checked={other} onChange={(e) => setOther(e.target.checked)} /> Being collected by someone other than the recipient
        </label>
        {other && <label>Collector's name<input required value={name} onChange={(e) => setName(e.target.value)} /></label>}

        <Alert>{err}</Alert>

        {mode === 'code' ? (
          <form onSubmit={submit}>
            <label>Tracking ID<input required value={trackingId} onChange={(e) => setTrackingId(e.target.value)} placeholder="PKG-20261124-A7E2" /></label>
            <label>6-digit code<input required inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></label>
            <button className="btn primary" disabled={busy}>{busy ? 'Verifying…' : 'Verify & hand over'}</button>
          </form>
        ) : (
          <div>
            {scanning ? <Scanner onScan={onScan} /> : <button className="btn primary" onClick={() => { setResult(null); setErr(''); setScanning(true); }}>📷 Start camera</button>}
            <p className="muted"><small>Camera works on localhost / HTTPS. Ask the resident to open “Show pickup QR” in their app.</small></p>
          </div>
        )}
      </div>

      {result && (
        <div className="alert success">
          <strong>✅ Handed over: {result.trackingId}</strong>
          <div>{result.courier} → {result.recipient.name} ({result.recipient.unit})</div>
          <div>Collected by: {result.collectedByName}</div>
          {result.flags.length > 0 && <div>Flags: <Flags flags={result.flags} /></div>}
        </div>
      )}
    </div>
  );
}
