import { useEffect, useState } from "react";
import Login from "./Login";
import "./App.css";

const BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:5001/api";
const API = `${BASE}/contacts`;
const EMPTY = { name: "", email: "", phone: "" };

export default function App() {
  const [token, setToken] = useState(sessionStorage.getItem("token"));
  const [contacts, setContacts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");

  // Send a request with the login token and turn failures into messages
  async function call(url, options) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      ...options,
    });
    if (res.status === 401) logout();
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || "Request failed");
    }
    return res.status === 204 ? null : res.json();
  }

  async function run(action) {
    setError("");
    try {
      await action();
      setContacts(await call(API)); // Read: refresh the list
    } catch (e) {
      setError(e.message === "Failed to fetch" ? "Cannot reach the backend. Is app.py running?" : e.message);
    }
  }

  useEffect(() => {
    if (token) run(async () => {});
  }, [token]);

  function reset() {
    setForm(EMPTY);
    setEditId(null);
  }

  function login(newToken) {
    sessionStorage.setItem("token", newToken);
    setError("");
    setToken(newToken);
  }

  function logout() {
    sessionStorage.removeItem("token");
    setToken(null);
    setContacts([]);
    reset();
  }

  function handleSubmit(e) {
    e.preventDefault();
    run(async () => {
      await call(editId ? `${API}/${editId}` : API, {
        method: editId ? "PUT" : "POST", // Update or Create
        body: JSON.stringify(form),
      });
      reset();
    });
  }

  function startEdit(c) {
    setEditId(c.id);
    setForm({ name: c.name, email: c.email, phone: c.phone });
  }

  function remove(c) {
    if (!window.confirm(`Delete ${c.name}?`)) return;
    run(async () => {
      await call(`${API}/${c.id}`, { method: "DELETE" });
      if (editId === c.id) reset();
    });
  }

  const field = (key, label, type = "text", required = true) => (
    <label>
      {label}
      <input
        type={type}
        required={required}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  );

  // No token means not logged in: show only the login form
  if (!token) return <Login api={BASE} onLogin={login} />;

  return (
    <main>
      <h1>Contacts</h1>

      <form onSubmit={handleSubmit}>
        {field("name", "Name")}
        {field("email", "Email", "email")}
        {field("phone", "Phone", "tel", false)}
        <button type="submit">{editId ? "Save changes" : "Add contact"}</button>
        {editId && <button type="button" className="quiet" onClick={reset}>Cancel</button>}
        <button type="button" className="quiet" onClick={logout}>Log out</button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}

      {contacts.length === 0 ? (
        <p>No contacts yet. Add your first one.</p>
      ) : (
        <ul>
          {contacts.map((c) => (
            <li key={c.id}>
              <div>
                <strong>{c.name}</strong>
                <span>{c.email}</span>
                <span>{c.phone}</span>
              </div>
              <button className="quiet" onClick={() => startEdit(c)}>Edit</button>
              <button className="quiet danger" onClick={() => remove(c)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}