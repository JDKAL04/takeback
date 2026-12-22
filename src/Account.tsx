import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { askForNewPassword, confirmEmail, linkEmail, logIn, logOut, pull, push, recoveryEmail, setNewPassword, watchAccount } from './cloud.ts';
import { merge, type SavedGame } from './saves.ts';

interface Props {
  saves: SavedGame[];
  onSaves: (change: (saves: SavedGame[]) => SavedGame[]) => void;
  /** The player logged out: their games are safe in the account, and should not stay for the next person. */
  onLeave: () => void;
}

export function Account({ saves, onSaves, onLeave }: Props) {
  const [name, setName] = useState<string | null>(null);
  const [status, setStatus] = useState<'' | 'saving' | 'saved' | 'offline'>('');
  const stored = useRef(new Map<string, string>()); // game id to the time of the copy in the account
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stop = () => {};
    let gone = false;
    watchAccount(setName).then((s) => (gone ? s() : (stop = s))).catch(() => setStatus('offline'));
    return () => {
      gone = true;
      stop();
    };
  }, []);

  useEffect(() => {
    setReady(false);
    stored.current.clear();
    if (!name) return;
    let gone = false;
    const fetchGames = () => pull().then((theirs) => {
      if (gone) return;
      for (const game of theirs) stored.current.set(game.id, game.updated);
      onSaves((mine) => merge(mine, theirs));
      setReady(true);
      setStatus('saved');
    }).catch(() => !gone && setStatus('offline'));
    fetchGames();
    window.addEventListener('online', fetchGames);
    return () => {
      gone = true;
      window.removeEventListener('online', fetchGames);
    };
  }, [name, onSaves]);

  const send = useCallback(async (games: SavedGame[]) => {
    const changed = games.filter((g) => Date.parse(g.updated) > Date.parse(stored.current.get(g.id) ?? '1970-01-01'));
    if (!changed.length) return;
    setStatus('saving');
    try {
      await push(changed);
    } catch (error) {
      setStatus('offline');
      throw error;
    }
    for (const game of changed) stored.current.set(game.id, game.updated);
    setStatus('saved');
  }, []);

  useEffect(() => {
    if (!name || !ready) return;
    const wait = setTimeout(() => send(saves).catch(() => {}), 1200); // one request for a move and its answer
    return () => clearTimeout(wait);
  }, [saves, name, ready, send]);

  const query = new URLSearchParams(location.search);
  if (query.get('recover')) return <NewPassword code={query.get('recover')!} />;
  if (query.get('confirm')) return <ConfirmEmail code={query.get('confirm')!} />;
  if (!name) return <LogIn />;
  return (
    <section className="account">
      <p>
        Logged in as <b>{name}</b>.{' '}
        <span role="status">{{ '': '', saving: 'Saving.', saved: 'Your games are saved to your account.', offline: 'Can\'t reach your account right now. Your games are saved in this browser.' }[status]}</span>
      </p>
      <button type="button" onClick={async () => {
        try {
          await send(saves);
        } catch {
          return; // logging out now would lose what is not saved yet
        }
        await logOut();
        onLeave();
      }}>Log out</button>
      <RecoveryEmail />
    </section>
  );
}

/** An optional email, only for a link to a new password. It counts once its owner opens the confirmation link. */
function RecoveryEmail() {
  const [state, setState] = useState<{ linked: string | null; waiting: string | null } | null>(null);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState({ text: '', failed: false });
  useEffect(() => {
    recoveryEmail().then(setState).catch(() => setState({ linked: null, waiting: null }));
  }, []);
  if (!state) return null;
  const { linked, waiting } = state;
  if (!editing) {
    return (
      <p className="recovery">
        {linked ? <>New-password links go to {linked}. </> : 'No email linked, so a forgotten password can\'t be reset. '}
        {waiting && <>Waiting for you to open the link sent to {waiting}. </>}
        {note.text && !note.failed && <>{note.text} </>}
        <button type="button" className="plain" onClick={() => setEditing(true)}>{linked || waiting ? 'Change it' : 'Link an email'}</button>
      </p>
    );
  }
  return (
    <form className="recovery" onSubmit={async (event) => {
      event.preventDefault();
      const email = String(new FormData(event.currentTarget).get('email')).trim() || null;
      const result = await linkEmail(email);
      setNote(result);
      if (!result.failed) {
        setState(email ? { linked, waiting: email } : { linked: null, waiting: null });
        setEditing(false);
      }
    }}>
      <label>Email for a new password <input name="email" type="email" autoComplete="email" defaultValue={waiting ?? linked ?? ''} autoFocus /></label>
      <p className="soft">We send a link to check it's yours. It is only used if you forget your password. Leave it empty to unlink.</p>
      {note.failed && <p className="warning" role="alert">{note.text}</p>}
      <button type="submit">Save</button>
    </form>
  );
}

/** Arrived from the link that confirms a recovery email. */
function ConfirmEmail({ code }: { code: string }) {
  const [text, setText] = useState('Checking the link.');
  useEffect(() => {
    void confirmEmail(code).then(setText);
  }, [code]);
  return (
    <section className="account">
      <p role="status">{text}</p>
      <button type="button" onClick={() => location.replace(location.pathname)}>Back to the game</button>
    </section>
  );
}

/** Arrived from a new-password link. */
function NewPassword({ code }: { code: string }) {
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="account" onSubmit={async (event) => {
      event.preventDefault();
      setBusy(true);
      const failed = await setNewPassword(code, String(new FormData(event.currentTarget).get('password')));
      setBusy(false);
      if (failed) setProblem(failed);
      else location.replace(location.pathname); // logged in now, and the used link is gone from the address bar
    }}>
      <h2>Choose a new password</h2>
      <label>New password <input name="password" type="password" minLength={8} autoComplete="new-password" required autoFocus /></label>
      <p className="warning" role="alert">{problem}</p>
      <button type="submit" className="main" disabled={busy}>Save and log in</button>
    </form>
  );
}

function LogIn() {
  const [open, setOpen] = useState(false);
  const [isNew, setNew] = useState(true);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  if (!open) {
    return (
      <section className="account">
        <p>Your games are saved in this browser. Log in to open them on your other devices too.</p>
        <button type="button" onClick={() => setOpen(true)}>Log in or sign up</button>
      </section>
    );
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const name = String(form.get('username'));
    if (forgot) setProblem(await askForNewPassword(name));
    else setProblem((await logIn(name, String(form.get('password')), isNew).catch(() => 'The login service did not answer. Your games are still saved in this browser.')) ?? '');
    setBusy(false);
  };
  if (forgot) {
    return (
      <form className="account" onSubmit={submit}>
        <h2>Forgot your password?</h2>
        <label>Username <input name="username" autoComplete="username" required autoFocus /></label>
        <p className="soft">If you linked an email to this account, a link for a new password goes there.</p>
        <p className="warning" role="status">{problem}</p>
        <button type="submit" className="main" disabled={busy}>Send the link</button>
        <button type="button" className="plain" onClick={() => { setForgot(false); setProblem(''); }}>Back to log in</button>
      </form>
    );
  }
  return (
    <form className="account" onSubmit={submit}>
      <h2>{isNew ? 'Sign up' : 'Log in'}</h2>
      <label>Username <input name="username" autoComplete="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" title="Letters, numbers and _" autoFocus /></label>
      <label>Password <input name="password" type="password" minLength={8} autoComplete={isNew ? 'new-password' : 'current-password'} required /></label>
      <p className="warning" role="alert">{problem}</p>
      <button type="submit" className="main" disabled={busy}>{isNew ? 'Sign up' : 'Log in'}</button>
      <button type="button" className="plain" onClick={() => { setNew(!isNew); setProblem(''); }}>{isNew ? 'I already have an account' : 'I need an account'}</button>
      {!isNew && <button type="button" className="plain" onClick={() => { setForgot(true); setProblem(''); }}>Forgot your password?</button>}
    </form>
  );
}
