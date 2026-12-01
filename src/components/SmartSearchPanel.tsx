import React, { useEffect, useMemo, useState } from "react";

/**
 * LifeRelay - single-file React/TypeScript prototype.
 * Paste into src/App.tsx in a standard Lovable React + Vite project.
 * This demo stores tasks in this browser's localStorage; it has no backend/auth.
 */

type TaskStatus = "pending" | "accepted" | "completed";
type Task = {
  id: string;
  title: string;
  details: string;
  assignee: string;
  due: string;
  category: string;
  status: TaskStatus;
  createdAt: number;
};

const STORAGE_KEY = "liferelay.tasks.v1";
const PEOPLE = ["Me", "Mom", "Dad", "Sister", "Brother", "Family"];
const CATEGORIES = ["Home", "College", "Work", "Personal"];

const starterTasks: Task[] = [
  {
    id: "sample-1",
    title: "Water the plants",
    details: "The balcony plants need watering this evening.",
    assignee: "Mom",
    due: "Today",
    category: "Home",
    status: "accepted",
    createdAt: Date.now() - 60000,
  },
  {
    id: "sample-2",
    title: "Receive the parcel",
    details: "A parcel is expected at the front door. Please keep it safe.",
    assignee: "Dad",
    due: "Today",
    category: "Home",
    status: "pending",
    createdAt: Date.now() - 120000,
  },
  {
    id: "sample-3",
    title: "Pay electricity bill",
    details: "Check the bill and complete the payment.",
    assignee: "Me",
    due: "Tomorrow",
    category: "Personal",
    status: "completed",
    createdAt: Date.now() - 180000,
  },
];

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadTasks(): Task[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as Task[]) : starterTasks;
  } catch {
    return starterTasks;
  }
}

function guessCategory(text: string): string {
  const lower = text.toLowerCase();
  if (/college|class|assignment|exam|lecture|campus/.test(lower)) return "College";
  if (/office|work|meeting|client|report/.test(lower)) return "Work";
  if (/bill|parcel|plant|home|door|grocer|clean|family/.test(lower)) return "Home";
  return "Personal";
}

function extractTitle(text: string): string {
  const cleaned = text
    .replace(/^(hey\s*)?(liferelay[, ]*)?/i, "")
    .replace(/^(please\s+)?(remind me to|remember to|i need to|can you|please|tell .* to)\s*/i, "")
    .trim();
  if (!cleaned) return "New responsibility";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).replace(/[.!?]+$/, "");
}

function inferAssignee(text: string): string {
  const lower = text.toLowerCase();
  for (const person of PEOPLE) {
    if (lower.includes(person.toLowerCase())) return person;
  }
  if (/mom|mother/.test(lower)) return "Mom";
  if (/dad|father/.test(lower)) return "Dad";
  return "Me";
}

function StatusPill({ status }: { status: TaskStatus }) {
  const label = status === "pending" ? "Needs acceptance" : status === "accepted" ? "Accepted" : "Completed";
  return <span className={`status status-${status}`}>{label}</span>;
}

export default function SmartSearchPanel() {
  const [tasks, setTasks] = useState<Task[]>(loadTasks);
  const [voiceText, setVoiceText] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDetails, setTaskDetails] = useState("");
  const [assignee, setAssignee] = useState("Me");
  const [due, setDue] = useState("Today");
  const [category, setCategory] = useState("Home");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [listening, setListening] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesFilter = filter === "All" || task.status === filter.toLowerCase();
      const query = search.trim().toLowerCase();
      const matchesSearch = !query || `${task.title} ${task.details} ${task.assignee}`.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [tasks, filter, search]);

  const counts = useMemo(() => ({
    all: tasks.length,
    pending: tasks.filter((task) => task.status === "pending").length,
    accepted: tasks.filter((task) => task.status === "accepted").length,
    completed: tasks.filter((task) => task.status === "completed").length,
  }), [tasks]);

  function addTask(title = taskTitle, details = taskDetails) {
    if (!title.trim()) {
      setNotice("Add a responsibility first.");
      return;
    }
    const newTask: Task = {
      id: makeId(),
      title: extractTitle(title),
      details: details.trim() || "Responsibility shared through LifeRelay.",
      assignee,
      due,
      category,
      status: "pending",
      createdAt: Date.now(),
    };
    setTasks((current) => [newTask, ...current]);
    setTaskTitle("");
    setTaskDetails("");
    setVoiceText("");
    setNotice(`Responsibility handed over to ${assignee}.`);
  }

  function createFromVoice() {
    const raw = voiceText.trim();
    if (!raw) return;
    setTaskTitle(extractTitle(raw));
    setTaskDetails(raw);
    setCategory(guessCategory(raw));
    setAssignee(inferAssignee(raw));
    setNotice("We prepared a task from your words. Review it and add it below.");
  }

  function startVoice() {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setNotice("Voice recognition is not supported in this browser. Please type your handover.");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setNotice("Couldn't hear that clearly. Try again or type it instead.");
    };
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript as string;
      setVoiceText(transcript);
      setNotice("Voice note captured. Tap ‘Turn into task’ to review it.");
    };
    recognition.start();
  }

  function updateStatus(id: string, status: TaskStatus) {
    setTasks((current) => current.map((task) => task.id === id ? { ...task, status } : task));
    setNotice(status === "completed" ? "Marked as completed." : status === "accepted" ? "Task accepted." : "Task reopened.");
  }

  function removeTask(id: string) {
    setTasks((current) => current.filter((task) => task.id !== id));
    setNotice("Responsibility removed.");
  }

  function resetDemo() {
    setTasks(starterTasks);
    setNotice("Demo responsibilities restored.");
  }

  return (
    <div className="app-shell">
      <style>{styles}</style>
      <header className="topbar">
        <a className="brand" href="#home" aria-label="LifeRelay home">
          <span className="brand-mark">↗</span><span>LifeRelay</span>
        </a>
        <nav className="topnav"><a href="#dashboard">Dashboard</a><a href="#handover">New handover</a></nav>
        <div className="profile"><span className="profile-dot">A</span><span>My space</span></div>
      </header>

      <main id="home" className="main-wrap">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">YOUR EVERYDAY HANDOVER ASSISTANT</p>
            <h1>Keep life moving,<br /><em>together.</em></h1>
            <p className="intro">Capture the little things, pass them to the right person, and know what’s taken care of.</p>
          </div>
          <div className="welcome-art" aria-hidden="true"><div className="sun"></div><div className="art-card card-one">📦 <small>Parcel arriving</small></div><div className="art-card card-two">🌱 <small>Water plants</small></div><div className="art-card card-three">✓ <small>All shared</small></div></div>
        </section>

        <section id="dashboard" className="stats-grid" aria-label="Task summary">
          <div className="stat-card"><span className="stat-icon">✦</span><span className="stat-label">All responsibilities</span><strong>{counts.all}</strong></div>
          <div className="stat-card"><span className="stat-icon orange">◷</span><span className="stat-label">Waiting</span><strong>{counts.pending}</strong></div>
          <div className="stat-card"><span className="stat-icon blue">↗</span><span className="stat-label">In progress</span><strong>{counts.accepted}</strong></div>
          <div className="stat-card"><span className="stat-icon green">✓</span><span className="stat-label">Completed</span><strong>{counts.completed}</strong></div>
        </section>

        <section id="handover" className="handover-panel">
          <div className="section-heading"><div><p className="eyebrow">MAKE A HANDOVER</p><h2>What needs to be remembered?</h2></div><span className="sparkle">✧</span></div>
          <p className="muted">Say it naturally or type a quick note. LifeRelay helps turn it into a responsibility.</p>
          <div className="voice-box">
            <div className="voice-top"><span className="mic-icon">♩</span><div><strong>Talk to LifeRelay</strong><p>“I’m leaving for college. Dad, please receive the parcel today.”</p></div></div>
            <div className="voice-actions"><button className={`button ${listening ? "button-live" : "button-dark"}`} onClick={startVoice}>{listening ? "Listening…" : "🎙 Start voice note"}</button><span className="or">or</span><input value={voiceText} onChange={(event) => setVoiceText(event.target.value)} placeholder="Type your handover here…" aria-label="Voice or text handover" /><button className="button button-soft" onClick={createFromVoice}>Turn into task</button></div>
          </div>
          <div className="form-grid">
            <label className="field wide"><span>Responsibility</span><input value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="e.g. Receive the parcel" /></label>
            <label className="field wide"><span>Context / details</span><textarea value={taskDetails} onChange={(event) => setTaskDetails(event.target.value)} placeholder="Add anything the person should know…" rows={2} /></label>
            <label className="field"><span>Hand over to</span><select value={assignee} onChange={(event) => setAssignee(event.target.value)}>{PEOPLE.map((person) => <option key={person}>{person}</option>)}</select></label>
            <label className="field"><span>When</span><select value={due} onChange={(event) => setDue(event.target.value)}><option>Today</option><option>Tomorrow</option><option>This week</option><option>Whenever possible</option></select></label>
            <label className="field"><span>Area</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label>
          </div>
          <div className="form-footer"><span className="muted small">A handover creates a task for the selected person.</span><button className="button button-primary" onClick={() => addTask()}>＋ Share responsibility</button></div>
        </section>

        <section className="tasks-section">
          <div className="section-heading"><div><p className="eyebrow">SHARED RESPONSIBILITIES</p><h2>Your handover board</h2></div><button className="text-button" onClick={resetDemo}>Reset demo</button></div>
          <div className="task-toolbar"><div className="filter-tabs">{["All", "Pending", "Accepted", "Completed"].map((item) => <button key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div><input className="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="⌕ Search tasks" aria-label="Search tasks" /></div>
          <div className="task-list">
            {visibleTasks.map((task) => <article className="task-card" key={task.id}>
              <div className={`task-symbol ${task.status}`}>{task.status === "completed" ? "✓" : task.category === "Home" ? "⌂" : task.category === "College" ? "▤" : "✦"}</div>
              <div className="task-content"><div className="task-title-row"><h3>{task.title}</h3><StatusPill status={task.status} /></div><p>{task.details}</p><div className="task-meta"><span>↗ {task.assignee}</span><span>◷ {task.due}</span><span>{task.category}</span></div></div>
              <div className="task-actions">{task.status === "pending" && <button onClick={() => updateStatus(task.id, "accepted")}>Accept</button>}{task.status !== "completed" && <button className="complete" onClick={() => updateStatus(task.id, "completed")}>✓ Done</button>}{task.status === "completed" && <button onClick={() => updateStatus(task.id, "accepted")}>Reopen</button>}<button className="delete" title="Delete task" onClick={() => removeTask(task.id)}>×</button></div>
            </article>)}
            {visibleTasks.length === 0 && <div className="empty-state"><span>☁</span><h3>Nothing here yet</h3><p>Try another filter or create a new handover above.</p></div>}
          </div>
        </section>

        <section className="bottom-note"><span className="note-icon">✧</span><div><strong>Life is easier when it’s shared.</strong><p>LifeRelay keeps the context with the task, so everyone knows what to do and why it matters.</p></div></section>
      </main>

      {notice && <div className="toast" role="status"><span>✓</span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
      <footer className="footer"><span>© {new Date().getFullYear()} LifeRelay</span><span>Everyday handovers, made human.</span></footer>
    </div>
  );
}

const styles = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
:root{font-family:'DM Sans',sans-serif;color:#252b2a;background:#f8f8f4;font-synthesis:none;text-rendering:optimizeLegibility}*{box-sizing:border-box}body{margin:0}.app-shell{min-height:100vh;background:radial-gradient(ellipse at 80% 0%,#e9f2e7 0,transparent 35%),#f8f8f4}.topbar{height:76px;padding:0 max(5vw,24px);display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #e7e9e2;background:#ffffffb8;backdrop-filter:blur(12px)}.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#243b32;font:800 22px Manrope,sans-serif;letter-spacing:-.8px}.brand-mark{display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:#cce5d0;color:#2f6c4c;font-size:22px}.topnav{display:flex;gap:30px}.topnav a{color:#66716b;text-decoration:none;font-size:14px;font-weight:600}.topnav a:hover{color:#2e6c4b}.profile{display:flex;align-items:center;gap:9px;color:#65716b;font-size:13px}.profile-dot{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#e7d9c5;color:#6a5135;font-weight:700}.main-wrap{width:min(1100px,90vw);margin:0 auto}.welcome-row{display:flex;align-items:center;justify-content:space-between;gap:30px;padding:58px 0 38px}.eyebrow{font-size:11px;font-weight:800;letter-spacing:1.7px;color:#679174;margin:0 0 12px}.welcome-row h1{font:800 clamp(36px,5vw,60px)/1.08 Manrope,sans-serif;letter-spacing:-2.8px;margin:0;color:#253b31}.welcome-row h1 em{font-style:normal;color:#6a9c76}.intro{max-width:510px;color:#758079;line-height:1.7;font-size:15px;margin:18px 0 0}.welcome-art{position:relative;width:340px;height:210px;flex-shrink:0}.sun{position:absolute;right:35px;top:5px;width:160px;height:160px;border-radius:50%;background:#e8f0d7}.art-card{position:absolute;background:#fff;border:1px solid #e8eae3;box-shadow:0 14px 40px #41513b12;border-radius:16px;padding:16px;font-size:23px;display:flex;gap:12px;align-items:center}.art-card small{font:600 12px 'DM Sans';color:#52635a}.card-one{left:0;top:25px;transform:rotate(-6deg)}.card-two{right:0;top:100px;transform:rotate(5deg)}.card-three{left:65px;bottom:0;color:#60966c;transform:rotate(2deg)}.stats-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:12px 0 34px}.stat-card{position:relative;background:#fff;border:1px solid #e8eae3;border-radius:18px;padding:20px 22px;min-height:124px}.stat-icon{display:grid;place-items:center;width:30px;height:30px;border-radius:10px;background:#e4f0e5;color:#5c9569;font-weight:700;margin-bottom:12px}.stat-icon.orange{background:#fff0dd;color:#bd8846}.stat-icon.blue{background:#e4eef8;color:#648bb2}.stat-icon.green{background:#e0f0e7;color:#4b9669}.stat-label{display:block;color:#7d8780;font-size:12px}.stat-card strong{position:absolute;right:22px;top:22px;font:800 28px Manrope;color:#283d32}.handover-panel{background:#fff;border:1px solid #e6e9e1;border-radius:24px;padding:30px;margin-bottom:42px;box-shadow:0 12px 40px #263d2b08}.section-heading{display:flex;align-items:center;justify-content:space-between;gap:15px}.section-heading h2{font:800 25px Manrope;letter-spacing:-.8px;margin:0;color:#2b3d32}.sparkle{font-size:30px;color:#8bb895}.muted{color:#8a938d;font-size:13px;line-height:1.6}.voice-box{background:#f5f8f2;border:1px solid #e6eee2;border-radius:17px;padding:18px;margin:22px 0}.voice-top{display:flex;align-items:center;gap:13px}.mic-icon{display:grid;place-items:center;width:42px;height:42px;border-radius:14px;background:#dcebdc;color:#5c936b;font-size:22px}.voice-top strong{font-size:14px;color:#3d5144}.voice-top p{font-size:12px;color:#929b92;margin:5px 0}.voice-actions{display:flex;align-items:center;gap:10px;margin-top:15px}.voice-actions input{flex:1;min-width:80px}.or{font-size:11px;color:#a0a8a0}.button{border:0;border-radius:11px;padding:12px 16px;font:700 12px 'DM Sans';cursor:pointer;white-space:nowrap;transition:transform .15s,opacity .15s}.button:hover{transform:translateY(-1px);opacity:.92}.button-dark{background:#294b37;color:white}.button-live{background:#b44e42;color:white}.button-soft{background:#e4eee1;color:#4f805d}.button-primary{background:#5f956c;color:white;padding:14px 20px}.form-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:15px}.field{display:flex;flex-direction:column;gap:8px}.field.wide{grid-column:1/-1}.field span{font-size:12px;font-weight:700;color:#59675e}.field input,.field textarea,.field select,.voice-actions input,.search{width:100%;border:1px solid #e3e7df;border-radius:11px;background:#fff;padding:12px 13px;font:13px 'DM Sans';color:#39483e;outline:none}.field input:focus,.field textarea:focus,.field select:focus,.voice-actions input:focus,.search:focus{border-color:#8db797;box-shadow:0 0 0 3px #8db79720}.field textarea{resize:vertical}.form-footer{display:flex;align-items:center;justify-content:space-between;gap:15px;margin-top:20px}.small{font-size:11px}.tasks-section{margin-bottom:38px}.text-button{border:0;background:transparent;color:#679174;font:700 12px 'DM Sans';cursor:pointer}.task-toolbar{display:flex;justify-content:space-between;align-items:center;gap:15px;margin:22px 0 14px}.filter-tabs{display:flex;gap:5px;background:#ecefe8;border-radius:12px;padding:4px}.filter-tabs button{border:0;background:transparent;padding:9px 13px;border-radius:9px;color:#778179;font:600 12px 'DM Sans';cursor:pointer}.filter-tabs button.active{background:#fff;color:#3e6f4d;box-shadow:0 2px 8px #263d2b0c}.search{width:220px}.task-list{display:flex;flex-direction:column;gap:11px}.task-card{display:flex;align-items:flex-start;gap:15px;padding:19px;background:#fff;border:1px solid #e7eae3;border-radius:17px}.task-symbol{display:grid;place-items:center;flex-shrink:0;width:42px;height:42px;border-radius:13px;background:#e8f1e5;color:#61916a;font-size:20px}.task-symbol.pending{background:#fff0df;color:#bd8846}.task-symbol.completed{background:#e4f1e8;color:#4b9669}.task-content{flex:1;min-width:0}.task-title-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.task-title-row h3{font:700 15px Manrope;margin:1px 0;color:#34483a}.task-content>p{font-size:12px;color:#8a938d;margin:7px 0 10px;line-height:1.55}.status{font-size:10px;font-weight:700;border-radius:20px;padding:5px 9px}.status-pending{background:#fff2df;color:#b7833f}.status-accepted{background:#e7eff8;color:#6686a8}.status-completed{background:#e4f2e8;color:#55916a}.task-meta{display:flex;gap:14px;flex-wrap:wrap;color:#8b958d;font-size:11px}.task-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.task-actions button{border:1px solid #e2e8df;background:#f8faf6;color:#63836a;border-radius:9px;padding:8px 10px;font:700 11px 'DM Sans';cursor:pointer}.task-actions button.complete{background:#e5f1e7;border-color:#e5f1e7;color:#4d8a5d}.task-actions button.delete{border:0;background:transparent;color:#b5bcb5;font-size:20px;padding:4px 7px}.empty-state{text-align:center;padding:45px 20px;background:#fff;border:1px dashed #dfe5dc;border-radius:18px;color:#87928a}.empty-state>span{font-size:30px}.empty-state h3{color:#4b5c50;margin:8px 0}.empty-state p{font-size:12px}.bottom-note{display:flex;align-items:center;gap:15px;padding:22px 25px;border-radius:18px;background:#eaf2e6;margin:35px 0 50px}.note-icon{font-size:30px;color:#6d9d76}.bottom-note strong{font:700 14px Manrope;color:#42644a}.bottom-note p{font-size:12px;color:#7b8b7d;margin:6px 0 0}.footer{display:flex;justify-content:space-between;padding:24px 5vw;border-top:1px solid #e7e9e2;color:#9aa29b;font-size:11px}.toast{position:fixed;right:22px;bottom:22px;display:flex;align-items:center;gap:10px;max-width:min(420px,90vw);padding:14px 16px;background:#2d4d37;color:#fff;border-radius:13px;box-shadow:0 12px 35px #1d332c30;font-size:13px;z-index:20}.toast>span{color:#bde3c4}.toast button{border:0;background:transparent;color:#d7e6d9;font-size:20px;cursor:pointer;margin-left:5px}
@media(max-width:760px){.topbar{height:65px}.topnav{display:none}.main-wrap{width:92vw}.welcome-row{padding:38px 0 22px}.welcome-art{width:230px;height:160px;transform:scale(.82);transform-origin:right center;margin-left:-30px}.welcome-row h1{font-size:40px;letter-spacing:-1.8px}.intro{font-size:13px}.stats-grid{grid-template-columns:repeat(2,1fr);gap:10px}.stat-card{min-height:110px;padding:16px}.stat-card strong{right:16px;top:18px}.handover-panel{padding:20px;border-radius:20px}.section-heading h2{font-size:21px}.voice-actions{flex-wrap:wrap}.voice-actions input{flex-basis:100%;order:3}.voice-actions .button-soft{order:4}.form-grid{grid-template-columns:1fr 1fr}.form-footer{align-items:flex-start;flex-direction:column}.form-footer .button{width:100%}.task-toolbar{align-items:stretch;flex-direction:column}.search{width:100%}.filter-tabs{overflow:auto}.filter-tabs button{flex:1}.task-card{gap:10px;padding:14px}.task-symbol{width:35px;height:35px}.task-actions{width:100%;margin-top:8px}.task-content{flex-basis:calc(100% - 50px)}.task-card{flex-wrap:wrap}.task-actions{padding-left:45px}.bottom-note{padding:18px}.footer{gap:10px;flex-wrap:wrap}}
@media(max-width:430px){.welcome-art{display:none}.welcome-row h1{font-size:42px}.form-grid{grid-template-columns:1fr}.field.wide{grid-column:auto}.filter-tabs button{padding:9px 10px}.task-meta{gap:9px}.task-actions{padding-left:0}}
`;
