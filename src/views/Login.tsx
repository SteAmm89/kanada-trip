import { useState, type FormEvent } from 'react';
import { authMessage, OTP_MINUTES, requestCode, session, stopWaiting, validCode, verifyCode, waiting } from '../lib/auth';
import { closeLogin, signedIn, useStore } from '../lib/store';
import { Field } from '../ui';

export default function Login({ canClose }: { canClose: boolean }) {
  const { sync } = useStore();
  const [sent, setSent] = useState(waiting);
  const [email, setEmail] = useState(sent);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setErr(''); setInfo('');
    try { await f(); } catch (e) { setErr(authMessage(e)); } finally { setBusy(false); }
  };
  const send = () => run(async () => { setSent(await requestCode(email)); setCode(''); setInfo('Code verschickt.'); });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!sent) return void send();
    if (!validCode(code)) { setErr('Bitte den ganzen Code aus der Mail eingeben.'); return; }
    void run(async () => { await verifyCode(sent, code); signedIn(); });
  };
  const blocked = sync === 'nomember' ? session()?.email : undefined;
  return (
    <main className="gate"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="88" /><h1>Anmelden</h1>
      {blocked && !sent && <p className="warn">{blocked} ist nicht für diese Reise freigegeben.</p>}
      <p>{sent ? <>Wir haben einen Code an <b>{sent}</b> geschickt. Er gilt {OTP_MINUTES} Minuten. Schau auch im Spam-Ordner nach.</> : 'Du bekommst einen Code per Mail. Das braucht es nur einmal pro Gerät.'}</p>
      <form className="stack" onSubmit={submit}>
        {sent
          ? <Field key="code" label="Code aus der Mail"><input value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={14} autoFocus onChange={(e) => setCode(e.target.value)} /></Field>
          : <Field key="mail" label="Mailadresse"><input value={email} type="email" autoComplete="email" autoCapitalize="none" required onChange={(e) => setEmail(e.target.value)} /></Field>}
        {err && <p className="error" role="alert">{err}</p>}
        {info && <p className="muted" role="status">{info}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? 'Moment …' : sent ? 'Anmelden' : 'Code senden'}</button>
      </form>
      {sent && <>
        <button className="btn soft wide" disabled={busy} onClick={() => void send()}>Code nochmals senden</button>
        <button className="text-btn" disabled={busy} onClick={() => { stopWaiting(); setSent(''); setErr(''); setInfo(''); }}>Andere Mailadresse</button>
      </>}
      {canClose && <button className="text-btn" onClick={closeLogin}>Später anmelden</button>}
    </main>
  );
}
