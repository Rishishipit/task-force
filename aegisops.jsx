import React, { useState, useEffect, useRef, useCallback } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { Shield, Terminal as TerminalIcon, AlertTriangle, Activity, Lock, Zap, CheckCircle2, Cpu, Radio, Ban, Eye } from 'lucide-react';

/* ---------------------------------- data ---------------------------------- */

const ATTACK_TYPES = [
  {
    type: 'SQL Injection',
    color: '#FF3B4E',
    severity: 'critical',
    fix: `# WAF rule deployed — id:100201
SecRule ARGS "@detectSQLi" \\
  "phase:2,deny,status:403,
   msg:'SQLi pattern blocked',
   log,auditlog"`,
    explain: (ip) =>
      `An attacker at ${ip} attempted to manipulate a database query by injecting SQL syntax into an input field. Left unchecked, this could expose customer records. A WAF rule now blocks the pattern in real time.`,
  },
  {
    type: 'Brute Force Login',
    color: '#FFB020',
    severity: 'high',
    fix: `# Rate-limit zone — nginx
limit_req_zone $binary_remote_addr
  zone=login:10m rate=3r/m;
ban_duration = 900s;`,
    explain: (ip) =>
      `${ip} attempted over 40 password combinations against the admin login endpoint in under a minute. The account is now locked and the source IP is throttled for 15 minutes.`,
  },
  {
    type: 'API Abuse',
    color: '#00D9FF',
    severity: 'medium',
    fix: `# API gateway policy
throttle:
  burst: 20
  rate: 5/s
key: api_key + source_ip`,
    explain: (ip) =>
      `${ip} issued an abnormally high request volume against a public API endpoint, consistent with automated scraping. Adaptive throttling is now applied to this key.`,
  },
  {
    type: 'XSS Attempt',
    color: '#B084F7',
    severity: 'medium',
    fix: `# CSP header update
Content-Security-Policy:
  script-src 'self';
  object-src 'none';`,
    explain: (ip) =>
      `${ip} injected a script payload into a public comment field, attempting to run code in other users' browsers. Content-Security-Policy headers now block inline script execution.`,
  },
  {
    type: 'DDoS Burst',
    color: '#FF3B4E',
    severity: 'critical',
    fix: `# Edge traffic shaping
max_conn_per_ip = 50
syn_cookie = enabled
challenge = js_proof_of_work`,
    explain: (ip) =>
      `A coordinated traffic burst originating from ${ip} and roughly 200 related addresses attempted to overwhelm the checkout service. Edge-layer shaping and a JS challenge are now active.`,
  },
];

const COUNTRIES = [
  ['Kyiv, UA', '77.221'], ['Sao Paulo, BR', '191.34'], ['Hanoi, VN', '113.161'],
  ['Bucharest, RO', '86.105'], ['Lagos, NG', '105.112'], ['Manila, PH', '203.177'],
  ['Sofia, BG', '82.145'], ['Jakarta, ID', '112.215'], ['Moscow, RU', '95.181'],
  ['Bogota, CO', '181.129'], ['Karachi, PK', '182.191'], ['Bangkok, TH', '171.96'],
];

const SEVERITY_STYLE = {
  critical: { bg: 'bg-[#FF3B4E]/15', text: 'text-[#FF3B4E]', ring: 'ring-[#FF3B4E]/40' },
  high: { bg: 'bg-[#FFB020]/15', text: 'text-[#FFB020]', ring: 'ring-[#FFB020]/40' },
  medium: { bg: 'bg-[#00D9FF]/15', text: 'text-[#00D9FF]', ring: 'ring-[#00D9FF]/40' },
};

const randIP = (prefix) => `${prefix}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
const pad = (n) => n.toString().padStart(2, '0');
const timeStr = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

let idCounter = 1;

/* ------------------------------- hex radar --------------------------------- */

function HexRadar({ latestPulse }) {
  const canvasRef = useRef(null);
  const blipsRef = useRef([]);
  const angleRef = useRef(0);
  const rafRef = useRef(null);
  const seenIds = useRef(new Set());

  useEffect(() => {
    if (latestPulse && !seenIds.current.has(latestPulse.id)) {
      seenIds.current.add(latestPulse.id);
      const ang = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.68;
      blipsRef.current.push({ ang, r, color: latestPulse.color, life: 1 });
      if (blipsRef.current.length > 24) blipsRef.current.shift();
    }
  }, [latestPulse]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let w, h, cx, cy, R;

    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      const size = Math.min(rect.width, rect.height);
      canvas.width = size * 2;
      canvas.height = size * 2;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      w = canvas.width; h = canvas.height; cx = w / 2; cy = h / 2; R = w * 0.44;
    };
    resize();
    window.addEventListener('resize', resize);

    const hexPoints = (x, y, r) => {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]);
      }
      return pts;
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);

      // concentric hex rings
      ctx.strokeStyle = 'rgba(0,217,255,0.14)';
      ctx.lineWidth = 2;
      for (let ring = 1; ring <= 4; ring++) {
        const r = (R / 4) * ring;
        const pts = hexPoints(cx, cy, r);
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.stroke();
      }
      // spokes
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + R * Math.cos(a), cy + R * Math.sin(a));
        ctx.stroke();
      }

      // sweep
      angleRef.current += 0.014;
      const grad = ctx.createConicGradient
        ? ctx.createConicGradient(angleRef.current - Math.PI / 2, cx, cy)
        : null;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const sweepWidth = 0.9;
      ctx.arc(cx, cy, R, angleRef.current, angleRef.current + sweepWidth);
      ctx.closePath();
      const lg = ctx.createLinearGradient(
        cx, cy,
        cx + R * Math.cos(angleRef.current + sweepWidth / 2),
        cy + R * Math.sin(angleRef.current + sweepWidth / 2)
      );
      lg.addColorStop(0, 'rgba(0,217,255,0.22)');
      lg.addColorStop(1, 'rgba(0,217,255,0)');
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.restore();

      // core shield
      ctx.beginPath();
      const pts = hexPoints(cx, cy, R * 0.16);
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,217,255,0.9)';
      ctx.shadowColor = 'rgba(0,217,255,0.9)';
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.shadowBlur = 0;

      // blips
      blipsRef.current.forEach((b) => {
        const x = cx + Math.cos(b.ang) * b.r * R;
        const y = cy + Math.sin(b.ang) * b.r * R;
        ctx.beginPath();
        ctx.arc(x, y, 16 * b.life + 4, 0, Math.PI * 2);
        ctx.fillStyle = b.color + Math.floor(b.life * 60).toString(16).padStart(2, '0');
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = b.color;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;
        b.life -= 0.006;
      });
      blipsRef.current = blipsRef.current.filter((b) => b.life > 0);

      rafRef.current = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="relative w-full aspect-square flex items-center justify-center">
      <canvas ref={canvasRef} />
    </div>
  );
}

/* ------------------------------- gauge ------------------------------------ */

function ThreatDial({ value }) {
  const color = value > 66 ? '#FF3B4E' : value > 33 ? '#FFB020' : '#2DD4BF';
  return (
    <div className="relative w-16 h-16 shrink-0">
      <div
        className="w-16 h-16 rounded-full"
        style={{
          background: `conic-gradient(${color} ${value * 3.6}deg, #1A2030 0deg)`,
        }}
      />
      <div className="absolute inset-[3px] rounded-full bg-[#0A0E14] flex items-center justify-center">
        <span className="text-xs font-mono font-semibold" style={{ color }}>{value}</span>
      </div>
    </div>
  );
}

/* --------------------------------- app ------------------------------------- */

export default function AegisOps() {
  const [attacks, setAttacks] = useState([]);
  const [logs, setLogs] = useState([]);
  const [traffic, setTraffic] = useState(() =>
    Array.from({ length: 24 }, (_, i) => ({ t: i, rps: 120 + Math.random() * 30 }))
  );
  const [typeCounts, setTypeCounts] = useState(
    ATTACK_TYPES.map((a) => ({ name: a.type.split(' ')[0], count: 0, color: a.color }))
  );
  const [stats, setStats] = useState({ blocked: 0, patches: 0, active: 0, rps: 132 });
  const [threatLevel, setThreatLevel] = useState(18);
  const [execSummary, setExecSummary] = useState(null);
  const logEndRef = useRef(null);
  const latestPulseRef = useRef(null);
  const [pulseTick, setPulseTick] = useState(null);

  const pushLog = useCallback((entry) => {
    setLogs((prev) => [...prev.slice(-60), entry]);
  }, []);

  const spawnAttack = useCallback(() => {
    const def = ATTACK_TYPES[Math.floor(Math.random() * ATTACK_TYPES.length)];
    const [country, prefix] = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)];
    const ip = randIP(prefix);
    const id = idCounter++;
    const now = new Date();
    const attack = { id, ip, country, type: def.type, severity: def.severity, color: def.color, time: timeStr(now), status: 'detecting' };

    setAttacks((prev) => [attack, ...prev].slice(0, 9));
    setStats((s) => ({ ...s, active: s.active + 1 }));
    setThreatLevel((t) => Math.min(96, t + (def.severity === 'critical' ? 22 : def.severity === 'high' ? 14 : 8)));
    setPulseTick({ id, color: def.color });

    pushLog({ id, kind: 'scan', text: `[SCANNING]  anomalous request pattern from ${ip} · ${country}` });

    setTimeout(() => pushLog({ id, kind: 'info', text: `[ANALYZING] classifying payload signature...` }), 550);

    setTimeout(() => {
      const conf = 91 + Math.floor(Math.random() * 8);
      pushLog({ id, kind: 'info', text: `[DECISION]  confidence ${conf}% — ${def.type} confirmed · severity ${def.severity}` });
      setAttacks((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'mitigating' } : a)));
    }, 1250);

    setTimeout(() => pushLog({ id, kind: 'action', text: `[ACTION]    deploying countermeasure — patching live rule set...` }), 2000);

    setTimeout(() => {
      pushLog({ id, kind: 'success', text: `[RESOLVED]  ${ip} blocked · fix committed to edge config` });
      setAttacks((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'blocked' } : a)));
      setStats((s) => ({ ...s, blocked: s.blocked + 1, patches: s.patches + 1, active: Math.max(0, s.active - 1) }));
      setThreatLevel((t) => Math.max(6, t - 16));
      setTypeCounts((prev) => prev.map((c) => (def.type.startsWith(c.name) ? { ...c, count: c.count + 1 } : c)));
      setExecSummary({ type: def.type, ip, severity: def.severity, color: def.color, text: def.explain(ip), fix: def.fix, time: timeStr(new Date()) });
    }, 2750);
  }, [pushLog]);

  // attack spawner
  useEffect(() => {
    const kick = setTimeout(spawnAttack, 900);
    const interval = setInterval(spawnAttack, 4200 + Math.random() * 1800);
    return () => { clearTimeout(kick); clearInterval(interval); };
  }, [spawnAttack]);

  // traffic ticker
  useEffect(() => {
    const interval = setInterval(() => {
      setTraffic((prev) => {
        const last = prev[prev.length - 1]?.rps ?? 130;
        const spike = attacks.some((a) => a.status !== 'blocked') ? 40 : 0;
        const next = Math.max(60, last + (Math.random() - 0.5) * 22 + spike * (Math.random() > 0.5 ? 1 : 0.3));
        const arr = [...prev.slice(-23), { t: (prev[prev.length - 1]?.t ?? 0) + 1, rps: Math.round(next) }];
        return arr;
      });
      setStats((s) => ({ ...s, rps: Math.max(80, Math.round(120 + Math.random() * 40 + (attacks.some((a) => a.status !== 'blocked') ? 60 : 0))) }));
      setThreatLevel((t) => Math.max(4, t - 0.6));
    }, 900);
    return () => clearInterval(interval);
  }, [attacks]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs]);

  const kindColor = { scan: '#00D9FF', info: '#8B93A6', action: '#FFB020', success: '#2DD4BF' };

  return (
    <div className="min-h-screen w-full bg-[#0A0E14] text-[#E4E7EB] font-sans" style={{ fontFamily: "'Inter', sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&display=swap');
        .font-display { font-family: 'Space Grotesk', sans-serif; }
        .font-mono2 { font-family: 'JetBrains Mono', monospace; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-thumb { background: #232A38; border-radius: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        @keyframes blinkDot { 0%,100%{opacity:1} 50%{opacity:.35} }
        .live-dot { animation: blinkDot 1.6s ease-in-out infinite; }
      `}</style>

      {/* header */}
      <header className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[#1A2030]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#00D9FF]/10 ring-1 ring-[#00D9FF]/30 flex items-center justify-center">
            <Shield size={18} className="text-[#00D9FF]" />
          </div>
          <div>
            <h1 className="font-display text-lg sm:text-xl tracking-tight leading-none">AEGIS<span className="text-[#00D9FF]">OPS</span></h1>
            <p className="text-[10px] uppercase tracking-widest text-[#6B7280] mt-0.5">Autonomous SOC · Virtual Analyst</p>
          </div>
        </div>
        <div className="flex items-center gap-4 sm:gap-6">
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#8B93A6] font-mono2">
            <span className="w-2 h-2 rounded-full bg-[#2DD4BF] live-dot" />
            SYSTEM ONLINE
          </div>
          <ThreatDial value={Math.round(threatLevel)} />
        </div>
      </header>

      <main className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* radar */}
        <section className="lg:col-span-4 bg-[#0D121B] rounded-xl border border-[#1A2030] p-4 flex flex-col">
          <div className="flex items-center gap-2 mb-2">
            <Radio size={14} className="text-[#00D9FF]" />
            <h2 className="font-display text-sm tracking-wide text-[#C4CAD6]">THREAT RADAR</h2>
          </div>
          <HexRadar latestPulse={pulseTick} />
          <p className="text-[11px] text-[#6B7280] text-center mt-2 font-mono2">live traffic sweep · blips = inbound anomalies</p>
        </section>

        {/* stat cards + charts */}
        <section className="lg:col-span-8 grid grid-cols-1 gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard icon={<Activity size={14} />} label="Requests / sec" value={stats.rps} accent="#00D9FF" />
            <StatCard icon={<AlertTriangle size={14} />} label="Active Threats" value={stats.active} accent="#FFB020" />
            <StatCard icon={<Ban size={14} />} label="IPs Blocked" value={stats.blocked} accent="#FF3B4E" />
            <StatCard icon={<CheckCircle2 size={14} />} label="Patches Deployed" value={stats.patches} accent="#2DD4BF" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#0D121B] rounded-xl border border-[#1A2030] p-4">
              <h3 className="text-xs font-display tracking-wide text-[#C4CAD6] mb-2">TRAFFIC VOLUME</h3>
              <ResponsiveContainer width="100%" height={140}>
                <LineChart data={traffic}>
                  <CartesianGrid stroke="#1A2030" vertical={false} />
                  <XAxis dataKey="t" hide />
                  <YAxis hide domain={['dataMin - 10', 'dataMax + 10']} />
                  <Tooltip contentStyle={{ background: '#0D121B', border: '1px solid #1A2030', borderRadius: 8, fontSize: 11 }} labelFormatter={() => ''} />
                  <Line type="monotone" dataKey="rps" stroke="#00D9FF" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="bg-[#0D121B] rounded-xl border border-[#1A2030] p-4">
              <h3 className="text-xs font-display tracking-wide text-[#C4CAD6] mb-2">ATTACK TYPES (SESSION)</h3>
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={typeCounts}>
                  <CartesianGrid stroke="#1A2030" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#6B7280', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis hide />
                  <Tooltip contentStyle={{ background: '#0D121B', border: '1px solid #1A2030', borderRadius: 8, fontSize: 11 }} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {typeCounts.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* terminal */}
        <section className="lg:col-span-6 bg-[#0D121B] rounded-xl border border-[#1A2030] flex flex-col h-[340px]">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-[#1A2030]">
            <TerminalIcon size={14} className="text-[#2DD4BF]" />
            <h2 className="font-display text-sm tracking-wide text-[#C4CAD6]">AI AGENT — LIVE EXECUTION</h2>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-3 font-mono2 text-[12px] leading-relaxed">
            {logs.map((l, i) => (
              <div key={i} style={{ color: kindColor[l.kind] }} className="whitespace-pre-wrap">{l.text}</div>
            ))}
            <div ref={logEndRef} />
          </div>
        </section>

        {/* threat feed */}
        <section className="lg:col-span-6 bg-[#0D121B] rounded-xl border border-[#1A2030] flex flex-col h-[340px]">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-[#1A2030]">
            <Eye size={14} className="text-[#FFB020]" />
            <h2 className="font-display text-sm tracking-wide text-[#C4CAD6]">THREAT FEED</h2>
          </div>
          <div className="flex-1 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="text-[#6B7280] sticky top-0 bg-[#0D121B]">
                <tr className="text-left">
                  <th className="px-4 py-2 font-medium">Time</th>
                  <th className="px-2 py-2 font-medium">Origin</th>
                  <th className="px-2 py-2 font-medium">Type</th>
                  <th className="px-2 py-2 font-medium">Severity</th>
                  <th className="px-4 py-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {attacks.map((a) => {
                  const s = SEVERITY_STYLE[a.severity];
                  return (
                    <tr key={a.id} className="border-t border-[#1A2030]">
                      <td className="px-4 py-2 font-mono2 text-[#8B93A6]">{a.time}</td>
                      <td className="px-2 py-2">
                        <div className="font-mono2">{a.ip}</div>
                        <div className="text-[#6B7280] text-[10px]">{a.country}</div>
                      </td>
                      <td className="px-2 py-2">{a.type}</td>
                      <td className="px-2 py-2">
  