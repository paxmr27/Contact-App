import { useState } from "react";

export default function Login({ api, onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch(`${api}/${isSignUp ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, code }),
      });
      const data = await res.json();
      if (res.ok) onLogin(data.token);
      else setError(data.error);
    } catch {
      setError("Cannot reach the backend. Is app.py running?");
    }
  }

  return (
    <main style={{ display: "block", maxWidth: "24rem" }}>
      <h1>{isSignUp ? "Sign up" : "Log in"}</h1>
      <form onSubmit={handleSubmit} style={{ marginTop: "1rem" }}>
        <label>
          Username
          <input required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label>
          Password
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {isSignUp && (
          <label>
            Invite code
            <input type="password" required value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
        )}
        <button type="submit">{isSignUp ? "Create account" : "Log in"}</button>
        <button type="button" className="quiet" onClick={() => { setIsSignUp(!isSignUp); setError(""); }}>
          {isSignUp ? "I already have an account" : "Sign up"}
        </button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}