import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { logIn, logOut, pull, push, watchAccount } from './cloud.ts';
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
    </section>
  );
}

/** Just logging in and out, for the roguelike, whose progress is kept in the account on its own. */
export function RunAccount() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let stop = () => {};
    let gone = false;
    watchAccount(setName).then((s) => (gone ? s() : (stop = s))).catch(() => {});
    return () => {
      gone = true;
      stop();
    };
  }, []);
  if (!name) return <LogIn why="Your run, stars, upgrades and stats are kept in this browser. Log in to carry them to any device." />;
  return (
    <section className="account">
      <p>Logged in as <b>{name}</b>. Your run, stars, upgrades and stats are saved to your account as you play.</p>
      <button type="button" onClick={() => void logOut()}>Log out</button>
    </section>
  );
}

function LogIn({ why = 'Your games are saved in this browser. Log in to open them on your other devices too.' }: { why?: string }) {
  const [open, setOpen] = useState(false);
  const [isNew, setNew] = useState(true);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <section className="account">
        <p>{why}</p>
        <button type="button" onClick={() => setOpen(true)}>Log in or sign up</button>
      </section>
    );
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setProblem((await logIn(String(form.get('username')), String(form.get('password')), isNew).catch(() => 'The login service did not answer. Your games are still saved in this browser.')) ?? '');
    setBusy(false);
  };
  return (
    <form className="account" onSubmit={submit}>
      <h2>{isNew ? 'Sign up' : 'Log in'}</h2>
      <label>Username <input name="username" autoComplete="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" title="Letters, numbers and _" autoFocus /></label>
      <label>Password <input name="password" type="password" minLength={8} autoComplete={isNew ? 'new-password' : 'current-password'} required /></label>
      {isNew && <p className="soft">There is no email and no password reset, so keep the password somewhere safe.</p>}
      <p className="warning" role="alert">{problem}</p>
      <button type="submit" className="main" disabled={busy}>{isNew ? 'Sign up' : 'Log in'}</button>
      <button type="button" className="plain" onClick={() => { setNew(!isNew); setProblem(''); }}>{isNew ? 'I already have an account' : 'I need an account'}</button>
    </form>
  );
}
