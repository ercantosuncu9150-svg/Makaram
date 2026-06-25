const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const path = require('path');
const fs = require('fs');

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

app.use(express.json());

const accounts = {};
let accountCounter = 0;
const sessionsDir = path.join(__dirname, '.ww_sessions');
if (!fs.existsSync(sessionsDir)) fs.mkdirSync(sessionsDir, { recursive: true });

let campaignState = {
  running: false, accountId: null, messages: [], targets: [],
  speed: 5000, loop: true, typing: true,
  totalSent: 0, loopCount: 0, stopFlag: false,
};

const HTML = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
<title>WP Sender Pro</title>
<script src="/socket.io/socket.io.js"></script>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
:root{
  --bg:#0a0e1a;--bg2:#111827;--bg3:#1a2235;--card:#1e2a3a;
  --border:#2a3a52;--green:#25d366;--green2:#1db954;--blue:#3b82f6;
  --red:#ef4444;--yellow:#f59e0b;--text:#e8edf5;--muted:#7a8aa0;--accent:#6366f1;
}
*{margin:0;padding:0;box-sizing:border-box;}
html,body{height:100%;font-family:'Inter',sans-serif;background:var(--bg);color:var(--text);overflow-x:hidden;}
.layout{display:flex;height:100dvh;overflow:hidden;}
.overlay{display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:40;}
.overlay.show{display:block;}
.sidebar{
  width:270px;min-width:270px;background:var(--bg2);
  border-right:1px solid var(--border);
  display:flex;flex-direction:column;overflow:hidden;
  transition:transform .3s ease;z-index:50;
}
@media(max-width:768px){
  .sidebar{position:fixed;top:0;left:0;height:100%;transform:translateX(-100%);}
  .sidebar.open{transform:translateX(0);}
}
.sidebar-header{padding:18px 16px 14px;border-bottom:1px solid var(--border);}
.logo{display:flex;align-items:center;gap:10px;margin-bottom:3px;}
.logo-icon{
  width:34px;height:34px;background:linear-gradient(135deg,var(--green),var(--green2));
  border-radius:10px;display:flex;align-items:center;justify-content:center;
  font-size:18px;flex-shrink:0;
  animation:logoGlow 3s ease-in-out infinite alternate;
}
@keyframes logoGlow{0%{box-shadow:0 0 12px rgba(37,211,102,.3);}100%{box-shadow:0 0 28px rgba(37,211,102,.6);}}
.logo-text{font-size:17px;font-weight:700;}
.logo-text span{color:var(--green);}
.subtitle{font-size:11px;color:var(--muted);}
.sidebar-section{padding:14px 16px;}
.section-title{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin-bottom:10px;}
.btn{display:inline-flex;align-items:center;gap:7px;padding:10px 14px;border-radius:10px;border:none;cursor:pointer;font-size:14px;font-weight:500;transition:all .2s;font-family:inherit;white-space:nowrap;}
.btn-green{background:linear-gradient(135deg,var(--green),var(--green2));color:#000;width:100%;justify-content:center;box-shadow:0 4px 14px rgba(37,211,102,.3);}
.btn-green:hover{transform:translateY(-1px);box-shadow:0 6px 18px rgba(37,211,102,.4);}
.btn-green:active{transform:translateY(0);}
.btn-blue{background:linear-gradient(135deg,var(--blue),#6366f1);color:#fff;box-shadow:0 4px 14px rgba(59,130,246,.3);}
.btn-blue:hover{transform:translateY(-1px);}
.btn-red{background:rgba(239,68,68,.15);color:var(--red);border:1px solid rgba(239,68,68,.3);}
.btn-red:hover{background:rgba(239,68,68,.25);}
.btn-ghost{background:transparent;color:var(--text);border:1px solid var(--border);}
.btn-ghost:hover{background:var(--card);}
.btn-sm{padding:6px 12px;font-size:13px;border-radius:8px;}
.accounts-list{display:flex;flex-direction:column;gap:7px;margin-top:10px;max-height:220px;overflow-y:auto;}
.account-card{background:var(--card);border:1px solid var(--border);border-radius:11px;padding:11px 12px;display:flex;align-items:center;gap:9px;transition:all .2s;}
.account-card:hover{border-color:var(--green);}
.account-avatar{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#2a3a52,#3a4a62);display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0;position:relative;}
.status-dot{width:9px;height:9px;border-radius:50%;position:absolute;bottom:-1px;right:-1px;border:2px solid var(--card);}
.status-dot.connected{background:var(--green);animation:pulse 2s infinite;}
.status-dot.connecting{background:var(--yellow);animation:pulse 1s infinite;}
.status-dot.disconnected{background:var(--red);}
@keyframes pulse{0%,100%{opacity:1;}50%{opacity:.45;}}
.account-info{flex:1;min-width:0;}
.account-name{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.account-status{font-size:11px;color:var(--muted);}
.account-remove{opacity:0;background:transparent;border:none;color:var(--red);cursor:pointer;font-size:15px;padding:4px;border-radius:6px;transition:opacity .2s;flex-shrink:0;}
.account-card:hover .account-remove{opacity:1;}
.sidebar-footer{margin-top:auto;padding:14px 16px;border-top:1px solid var(--border);}
.stats-row{display:flex;gap:10px;}
.stat-chip{flex:1;background:var(--card);border:1px solid var(--border);border-radius:10px;padding:10px;text-align:center;}
.stat-chip .num{font-size:20px;font-weight:700;color:var(--green);}
.stat-chip .lbl{font-size:10px;color:var(--muted);}
.main{flex:1;display:flex;flex-direction:column;overflow:hidden;min-width:0;}
.topbar{padding:12px 16px;background:var(--bg2);border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.menu-btn{display:none;background:var(--card);border:1px solid var(--border);color:var(--text);width:36px;height:36px;border-radius:9px;cursor:pointer;font-size:18px;align-items:center;justify-content:center;flex-shrink:0;}
@media(max-width:768px){.menu-btn{display:flex;}}
.topbar-title{font-size:17px;font-weight:700;margin-right:auto;}
.controls-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.ctrl-group{display:flex;align-items:center;gap:7px;background:var(--card);border:1px solid var(--border);border-radius:9px;padding:7px 12px;}
.ctrl-lbl{font-size:11px;color:var(--muted);white-space:nowrap;}
input[type=range]{-webkit-appearance:none;width:85px;height:3px;background:var(--border);border-radius:2px;outline:none;}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;border-radius:50%;background:var(--green);cursor:pointer;box-shadow:0 0 7px rgba(37,211,102,.5);}
.speed-val{font-size:13px;font-weight:600;color:var(--green);min-width:32px;}
.toggle-wrap{display:flex;align-items:center;gap:7px;}
.toggle{width:34px;height:19px;background:var(--border);border-radius:10px;position:relative;cursor:pointer;transition:background .2s;border:none;flex-shrink:0;}
.toggle.on{background:var(--green);}
.toggle::after{content:'';position:absolute;width:13px;height:13px;border-radius:50%;background:#fff;top:3px;left:3px;transition:transform .2s;box-shadow:0 1px 4px rgba(0,0,0,.3);}
.toggle.on::after{transform:translateX(15px);}
.toggle-label{font-size:12px;font-weight:500;}
.content{flex:1;display:flex;overflow:hidden;}
@media(max-width:600px){.content{flex-direction:column;}}
.msgs-panel{flex:1;display:flex;flex-direction:column;padding:14px 16px;gap:12px;overflow:hidden;min-width:0;}
.panel-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;}
.panel-title{font-size:14px;font-weight:600;}
.panel-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.msg-count{font-size:12px;color:var(--muted);}
.loop-badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:20px;font-size:11px;font-weight:600;background:rgba(99,102,241,.15);color:var(--accent);border:1px solid rgba(99,102,241,.3);}
.tbl-wrap{flex:1;overflow-y:auto;border:1px solid var(--border);border-radius:12px;background:var(--bg2);}
.msg-table{width:100%;border-collapse:collapse;}
.msg-table thead th{padding:10px 14px;text-align:left;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);background:var(--bg3);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:1;}
.msg-table tbody tr{border-bottom:1px solid rgba(42,58,82,.5);transition:background .15s;animation:rowIn .25s ease;}
@keyframes rowIn{from{opacity:0;transform:translateY(-6px);}to{opacity:1;transform:translateY(0);}}
.msg-table tbody tr:hover{background:var(--card);}
.msg-table tbody tr:last-child{border-bottom:none;}
.msg-table td{padding:9px 14px;font-size:13px;vertical-align:middle;}
.row-num{width:36px;font-size:11px;color:var(--muted);font-weight:600;}
.msg-input{width:100%;background:transparent;border:none;color:var(--text);font-size:13px;font-family:inherit;outline:none;padding:3px 0;}
.msg-input::placeholder{color:var(--muted);}
.msg-badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:20px;font-size:11px;font-weight:500;white-space:nowrap;}
.badge-pending{background:rgba(122,138,160,.15);color:var(--muted);}
.badge-sending{background:rgba(245,158,11,.15);color:var(--yellow);}
.badge-sent{background:rgba(37,211,102,.15);color:var(--green);}
.badge-error{background:rgba(239,68,68,.15);color:var(--red);}
.btn-del{background:transparent;border:none;color:var(--muted);cursor:pointer;font-size:15px;padding:3px 6px;border-radius:6px;transition:all .2s;}
.btn-del:hover{color:var(--red);background:rgba(239,68,68,.1);}
.sending-dots span{display:inline-block;width:4px;height:4px;border-radius:50%;background:var(--yellow);animation:dot 1.2s infinite;}
.sending-dots span:nth-child(2){animation-delay:.2s;}
.sending-dots span:nth-child(3){animation-delay:.4s;}
@keyframes dot{0%,80%,100%{transform:scale(.6);opacity:.5;}40%{transform:scale(1);opacity:1;}}
.add-bar{display:flex;gap:8px;}
.add-input{flex:1;background:var(--card);border:1px solid var(--border);border-radius:10px;padding:10px 13px;color:var(--text);font-size:13px;font-family:inherit;outline:none;transition:border-color .2s;min-width:0;}
.add-input:focus{border-color:var(--green);}
.add-input::placeholder{color:var(--muted);}
.targets-panel{width:300px;min-width:300px;border-left:1px solid var(--border);background:var(--bg2);display:flex;flex-direction:column;padding:14px 16px;gap:12px;overflow:hidden;}
@media(max-width:600px){.targets-panel{width:100%;min-width:unset;border-left:none;border-top:1px solid var(--border);max-height:45vh;}}
.targets-hdr{font-size:14px;font-weight:600;}
.acct-sel{background:var(--card);border:1px solid var(--border);border-radius:10px;padding:10px 13px;color:var(--text);font-size:13px;font-family:inherit;outline:none;width:100%;cursor:pointer;transition:border-color .2s;}
.acct-sel:focus{border-color:var(--green);}
.chats-list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:5px;}
.chat-item{display:flex;align-items:center;gap:9px;padding:9px 11px;border-radius:10px;border:1px solid var(--border);background:var(--card);cursor:pointer;transition:all .2s;}
.chat-item:hover{border-color:var(--accent);}
.chat-item.selected{border-color:var(--green);background:rgba(37,211,102,.07);}
.chat-icon{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0;}
.chat-icon.group{background:rgba(99,102,241,.15);}
.chat-icon.dm{background:rgba(37,211,102,.12);}
.chat-name{flex:1;font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.chat-type{font-size:10px;color:var(--muted);}
.chat-check{width:17px;height:17px;border-radius:50%;border:2px solid var(--border);display:flex;align-items:center;justify-content:center;font-size:9px;flex-shrink:0;transition:all .2s;}
.chat-item.selected .chat-check{background:var(--green);border-color:var(--green);color:#000;}
.targets-actions{display:flex;gap:7px;}
.targets-actions .btn{flex:1;justify-content:center;}
.progress-section{padding:10px 16px;background:var(--bg2);border-top:1px solid var(--border);display:flex;align-items:center;gap:14px;flex-wrap:wrap;}
.pb-wrap{flex:1;min-width:100px;background:var(--border);border-radius:3px;height:5px;overflow:hidden;}
.pb{height:100%;background:linear-gradient(90deg,var(--green),#06d6a0);border-radius:3px;transition:width .5s ease;box-shadow:0 0 8px rgba(37,211,102,.5);}
.progress-text{font-size:12px;color:var(--muted);white-space:nowrap;}
.action-btns{display:flex;gap:8px;}
.modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.78);backdrop-filter:blur(8px);z-index:100;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .3s;}
.modal-overlay.show{opacity:1;pointer-events:all;}
.modal{background:var(--bg2);border:1px solid var(--border);border-radius:20px;padding:30px 28px;text-align:center;max-width:360px;width:90%;transform:scale(.9);transition:transform .3s;box-shadow:0 25px 60px rgba(0,0,0,.5);position:relative;}
.modal-overlay.show .modal{transform:scale(1);}
.modal-title{font-size:21px;font-weight:700;margin-bottom:5px;}
.modal-sub{font-size:13px;color:var(--muted);margin-bottom:22px;}
.qr-wrap{width:220px;height:220px;margin:0 auto 18px;background:#fff;border-radius:16px;display:flex;align-items:center;justify-content:center;animation:qrGlow 2s ease-in-out infinite alternate;overflow:hidden;}
@keyframes qrGlow{0%{box-shadow:0 0 25px rgba(37,211,102,.25);}100%{box-shadow:0 0 45px rgba(37,211,102,.55);}}
.qr-img{width:200px;height:200px;display:block;image-rendering:pixelated;}
.qr-loading{display:flex;flex-direction:column;align-items:center;gap:12px;color:var(--muted);font-size:13px;}
.spinner{width:34px;height:34px;border:3px solid var(--border);border-top-color:var(--green);border-radius:50%;animation:spin .8s linear infinite;}
@keyframes spin{to{transform:rotate(360deg);}}
.qr-hint{font-size:12px;color:var(--muted);line-height:1.6;}
.modal-close{position:absolute;top:14px;right:14px;background:var(--card);border:1px solid var(--border);color:var(--text);width:30px;height:30px;border-radius:8px;cursor:pointer;font-size:15px;display:flex;align-items:center;justify-content:center;transition:all .2s;}
.modal-close:hover{background:var(--border);}
.toast-box{position:fixed;top:16px;right:16px;display:flex;flex-direction:column;gap:7px;z-index:200;max-width:300px;}
.toast{background:var(--card);border:1px solid var(--border);border-radius:11px;padding:12px 16px;font-size:13px;display:flex;align-items:center;gap:9px;animation:toastIn .3s ease;box-shadow:0 8px 22px rgba(0,0,0,.3);}
@keyframes toastIn{from{opacity:0;transform:translateX(28px);}to{opacity:1;transform:translateX(0);}}
.toast.success{border-color:rgba(37,211,102,.4);}
.toast.error{border-color:rgba(239,68,68,.4);}
.toast.info{border-color:rgba(59,130,246,.4);}
::-webkit-scrollbar{width:5px;}
::-webkit-scrollbar-track{background:transparent;}
::-webkit-scrollbar-thumb{background:var(--border);border-radius:3px;}
.empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--muted);font-size:13px;text-align:center;padding:20px;}
.empty-icon{font-size:42px;opacity:.35;}
</style>
</head>
<body>

<div class="overlay" id="overlay" onclick="closeSidebar()"></div>

<div class="layout">
  <aside class="sidebar" id="sidebar">
    <div class="sidebar-header">
      <div class="logo">
        <div class="logo-icon">💬</div>
        <div class="logo-text">WP <span>Sender</span></div>
      </div>
      <div class="subtitle">Toplu Mesaj Gönderici Pro</div>
    </div>
    <div class="sidebar-section">
      <div class="section-title">Hesaplar</div>
      <button class="btn btn-green" onclick="addAccount()">+ Hesap Ekle (QR)</button>
      <div class="accounts-list" id="accountsList">
        <div class="empty" style="padding:16px 0;font-size:12px;"><span>Henüz hesap yok</span></div>
      </div>
    </div>
    <div class="sidebar-footer">
      <div class="stats-row">
        <div class="stat-chip"><div class="num" id="totalSent">0</div><div class="lbl">Gönderildi</div></div>
        <div class="stat-chip"><div class="num" id="totalLoop" style="color:var(--accent)">0</div><div class="lbl">Döngü</div></div>
      </div>
    </div>
  </aside>

  <main class="main">
    <div class="topbar">
      <button class="menu-btn" onclick="openSidebar()">☰</button>
      <div class="topbar-title">Mesaj Kampanyası</div>
      <div class="controls-row">
        <div class="ctrl-group">
          <span class="ctrl-lbl">Hız:</span>
          <input type="range" id="speedRange" min="1" max="30" value="5" oninput="updateSpeed(this.value)">
          <span class="speed-val" id="speedVal">5s</span>
        </div>
        <div class="ctrl-group">
          <div class="toggle-wrap">
            <button class="toggle on" id="loopToggle" onclick="toggleLoop()"></button>
            <span class="toggle-label">♾ Döngü</span>
          </div>
        </div>
        <div class="ctrl-group">
          <div class="toggle-wrap">
            <button class="toggle on" id="typingToggle" onclick="toggleTyping()"></button>
            <span class="toggle-label">⌨ Typing</span>
          </div>
        </div>
      </div>
    </div>

    <div class="content">
      <div class="msgs-panel">
        <div class="panel-hdr">
          <div class="panel-title">📝 Mesajlar</div>
          <div class="panel-meta">
            <span class="msg-count" id="msgCount">0 mesaj</span>
            <span class="loop-badge" id="loopBadge">♾ DÖNGÜ AKTİF</span>
          </div>
        </div>
        <div class="tbl-wrap">
          <table class="msg-table">
            <thead><tr><th class="row-num">#</th><th>Mesaj</th><th style="width:90px">Durum</th><th style="width:36px"></th></tr></thead>
            <tbody id="msgBody">
              <tr><td colspan="4"><div class="empty" style="padding:36px 0">
                <div class="empty-icon">✉️</div>
                <span>Alttaki kutudan mesaj ekleyin</span>
                <span style="font-size:11px">Her satır ayrı bir mesaj</span>
              </div></td></tr>
            </tbody>
          </table>
        </div>
        <div class="add-bar">
          <input type="text" class="add-input" id="newMsgInput" placeholder="Mesaj yazın... (Enter ile ekle)" onkeydown="if(event.key==='Enter')addMessage()">
          <button class="btn btn-blue btn-sm" onclick="addMessage()">+ Ekle</button>
          <button class="btn btn-ghost btn-sm" onclick="clearMessages()">🗑</button>
        </div>
      </div>

      <div class="targets-panel">
        <div class="targets-hdr">🎯 Hedef Sohbetler</div>
        <select class="acct-sel" id="targetAccount">
          <option value="">— Hesap seçin —</option>
        </select>
        <div class="targets-actions">
          <button class="btn btn-ghost btn-sm" onclick="loadChats()">🔄 Sohbetleri Yükle</button>
          <button class="btn btn-ghost btn-sm" id="selectAllBtn" onclick="selectAllChats()" style="display:none">✅ Tümü</button>
        </div>
        <div class="chats-list" id="chatsList">
          <div class="empty"><div class="empty-icon">💬</div><span>Hesap seçip sohbetleri yükleyin</span></div>
        </div>
      </div>
    </div>

    <div class="progress-section">
      <div class="pb-wrap"><div class="pb" id="progressBar" style="width:0%"></div></div>
      <div class="progress-text" id="progressText">Hazır</div>
      <div class="action-btns">
        <button class="btn btn-red btn-sm" id="stopBtn" onclick="stopCampaign()" style="display:none">⏹ Durdur</button>
        <button class="btn btn-green" id="startBtn" onclick="startCampaign()">▶ Başlat</button>
      </div>
    </div>
  </main>
</div>

<div class="modal-overlay" id="qrModal">
  <div class="modal">
    <button class="modal-close" onclick="closeQR()">✕</button>
    <div class="modal-title">📱 WhatsApp Bağla</div>
    <div class="modal-sub">Telefonunuzla QR kodu tarayın</div>
    <div class="qr-wrap" id="qrWrap">
      <div class="qr-loading"><div class="spinner"></div><span>QR bekleniyor...</span></div>
    </div>
    <div class="qr-hint">WhatsApp → Ayarlar → Bağlı Cihazlar → Cihaz Ekle</div>
  </div>
</div>

<div class="toast-box" id="toasts"></div>

<script>
const socket = io();
let messages=[], accounts={}, chats=[], selectedChats=new Set();
let campaignRunning=false, loopEnabled=true, typingEnabled=true, speed=5;
let totalSent=0, totalLoop=0, currentAccount=null;

function openSidebar(){
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('overlay').classList.add('show');
}
function closeSidebar(){
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('overlay').classList.remove('show');
}

socket.on('connect', () => { socket.emit('get_accounts'); });

socket.on('accounts', (data) => {
  accounts = data;
  renderAccounts();
  updateTargetSelect();
});

socket.on('qr', ({ accountId, qr }) => {
  showModal();
  document.getElementById('qrWrap').innerHTML = '<img class="qr-img" src="' + qr + '" alt="QR Code">';
});

socket.on('account_ready', ({ accountId, name, phone }) => {
  showToast('success', '✅ ' + (name || phone || 'Hesap') + ' bağlandı!');
  closeQR();
  socket.emit('get_accounts');
});

socket.on('account_disconnected', ({ accountId }) => {
  showToast('error', '❌ Hesap bağlantısı kesildi');
  socket.emit('get_accounts');
});

socket.on('chats', ({ accountId, chats: data }) => {
  chats = data;
  renderChats();
  document.getElementById('selectAllBtn').style.display = '';
});

socket.on('msg_status', ({ msgIndex, status, current, total, loop, sent }) => {
  updateMsgStatus(msgIndex, status);
  if (sent !== undefined) { totalSent = sent; document.getElementById('totalSent').textContent = sent; }
  if (loop !== undefined) { totalLoop = loop; document.getElementById('totalLoop').textContent = loop; }
  if (total > 0) {
    document.getElementById('progressBar').style.width = Math.round((current/total)*100) + '%';
    document.getElementById('progressText').textContent = current + '/' + total + ' mesaj' + (loop > 0 ? ' · ' + loop + '. döngü' : '');
  }
});

socket.on('campaign_done', ({ loop, sent }) => {
  totalLoop = loop;
  document.getElementById('totalLoop').textContent = loop;
  if (!loopEnabled) {
    campaignRunning = false;
    document.getElementById('startBtn').style.display = '';
    document.getElementById('stopBtn').style.display = 'none';
    document.getElementById('progressText').textContent = '✅ Tamamlandı! ' + sent + ' mesaj';
    showToast('success', '✅ ' + sent + ' mesaj gönderildi.');
    resetMsgStatuses();
  }
});

socket.on('campaign_stopped', () => {
  campaignRunning = false;
  document.getElementById('startBtn').style.display = '';
  document.getElementById('stopBtn').style.display = 'none';
  document.getElementById('progressText').textContent = '⏹ Durduruldu';
  resetMsgStatuses();
  showToast('info', '⏹ Kampanya durduruldu');
});

socket.on('error_msg', ({ message }) => { showToast('error', '❌ ' + message); });

function addAccount() {
  showModal();
  socket.emit('add_account');
}

function removeAccount(id) {
  if (!confirm('Bu hesabı kaldırmak istiyor musunuz?')) return;
  socket.emit('remove_account', { accountId: id });
}

function renderAccounts() {
  const list = document.getElementById('accountsList');
  const keys = Object.keys(accounts);
  if (!keys.length) {
    list.innerHTML = '<div class="empty" style="padding:14px 0;font-size:12px;"><span>Henüz hesap yok</span></div>';
    return;
  }
  list.innerHTML = keys.map(id => {
    const a = accounts[id];
    const dc = a.status === 'connected' ? 'connected' : a.status === 'connecting' ? 'connecting' : 'disconnected';
    const label = a.status === 'connected' ? '🟢 Bağlı' : a.status === 'connecting' ? '🟡 Bağlanıyor...' : '🔴 Kesik';
    return '<div class="account-card">' +
      '<div class="account-avatar">👤<span class="status-dot ' + dc + '"></span></div>' +
      '<div class="account-info"><div class="account-name">' + esc(a.name || a.phone || 'Hesap ' + id.slice(-4)) + '</div>' +
      '<div class="account-status">' + label + '</div></div>' +
      '<button class="account-remove" onclick="removeAccount(\'' + id + '\')">✕</button></div>';
  }).join('');
}

function updateTargetSelect() {
  const sel = document.getElementById('targetAccount');
  const cur = sel.value;
  const keys = Object.keys(accounts).filter(id => accounts[id].status === 'connected');
  sel.innerHTML = '<option value="">— Hesap seçin —</option>' +
    keys.map(id => '<option value="' + id + '">' + esc(accounts[id].name || accounts[id].phone || 'Hesap ' + id.slice(-4)) + '</option>').join('');
  if (cur && keys.includes(cur)) sel.value = cur;
}

function loadChats() {
  const accountId = document.getElementById('targetAccount').value;
  if (!accountId) { showToast('error', 'Lütfen bir hesap seçin'); return; }
  currentAccount = accountId;
  document.getElementById('chatsList').innerHTML = '<div class="empty"><div class="spinner"></div><span>Yükleniyor...</span></div>';
  socket.emit('get_chats', { accountId });
}

function renderChats() {
  const list = document.getElementById('chatsList');
  if (!chats || !chats.length) { list.innerHTML = '<div class="empty"><span>Sohbet bulunamadı</span></div>'; return; }
  list.innerHTML = chats.map(c =>
    '<div class="chat-item ' + (selectedChats.has(c.id) ? 'selected' : '') + '" onclick="toggleChat(\'' + c.id + '\')">' +
    '<div class="chat-icon ' + (c.isGroup ? 'group' : 'dm') + '">' + (c.isGroup ? '👥' : '👤') + '</div>' +
    '<div style="flex:1;min-width:0;"><div class="chat-name">' + esc(c.name) + '</div><div class="chat-type">' + (c.isGroup ? 'Grup' : 'DM') + '</div></div>' +
    '<div class="chat-check">' + (selectedChats.has(c.id) ? '✓' : '') + '</div></div>'
  ).join('');
}

function toggleChat(id) {
  if (selectedChats.has(id)) selectedChats.delete(id); else selectedChats.add(id);
  renderChats();
}

function selectAllChats() {
  if (selectedChats.size === chats.length) selectedChats.clear(); else chats.forEach(c => selectedChats.add(c.id));
  renderChats();
}

function addMessage() {
  const inp = document.getElementById('newMsgInput'), t = inp.value.trim();
  if (!t) return;
  messages.push({ text: t, status: 'pending' });
  inp.value = '';
  renderMessages();
}

function deleteMessage(i) { messages.splice(i, 1); renderMessages(); }

function clearMessages() {
  if (!messages.length || !confirm('Tüm mesajları sil?')) return;
  messages = []; renderMessages();
}

function renderMessages() {
  const body = document.getElementById('msgBody');
  document.getElementById('msgCount').textContent = messages.length + ' mesaj';
  if (!messages.length) {
    body.innerHTML = '<tr><td colspan="4"><div class="empty" style="padding:36px 0"><div class="empty-icon">✉️</div><span>Alttaki kutudan mesaj ekleyin</span><span style="font-size:11px">Her satır ayrı bir mesaj</span></div></td></tr>';
    return;
  }
  body.innerHTML = messages.map((m, i) =>
    '<tr><td class="row-num">' + (i+1) + '</td>' +
    '<td><input class="msg-input" value="' + esc(m.text) + '" oninput="messages[' + i + '].text=this.value" placeholder="Mesaj..."></td>' +
    '<td>' + badge(m.status) + '</td>' +
    '<td><button class="btn-del" onclick="deleteMessage(' + i + ')">✕</button></td></tr>'
  ).join('');
}

function badge(s) {
  return ({
    pending: '<span class="msg-badge badge-pending">⏳ Bekliyor</span>',
    sending: '<span class="msg-badge badge-sending"><span class="sending-dots"><span></span><span></span><span></span></span> Gönderiliyor</span>',
    sent: '<span class="msg-badge badge-sent">✓ Gönderildi</span>',
    error: '<span class="msg-badge badge-error">✗ Hata</span>',
  })[s] || '<span class="msg-badge badge-pending">⏳ Bekliyor</span>';
}

function updateMsgStatus(i, s) { if (messages[i]) messages[i].status = s; renderMessages(); }
function resetMsgStatuses() { messages = messages.map(m => ({ ...m, status: 'pending' })); renderMessages(); }

function startCampaign() {
  if (!messages.length) { showToast('error', 'En az 1 mesaj ekleyin'); return; }
  if (!selectedChats.size) { showToast('error', 'En az 1 hedef seçin'); return; }
  const acct = document.getElementById('targetAccount').value;
  if (!acct) { showToast('error', 'Lütfen bir hesap seçin'); return; }
  currentAccount = acct;
  campaignRunning = true;
  document.getElementById('startBtn').style.display = 'none';
  document.getElementById('stopBtn').style.display = '';
  document.getElementById('progressText').textContent = 'Başlatılıyor...';
  document.getElementById('progressBar').style.width = '0%';
  socket.emit('start_campaign', {
    accountId: currentAccount,
    messages: messages.map(m => m.text),
    targets: Array.from(selectedChats),
    speed: speed * 1000,
    loop: loopEnabled,
    typing: typingEnabled,
  });
}

function stopCampaign() { socket.emit('stop_campaign'); }

function updateSpeed(val) {
  speed = parseInt(val);
  document.getElementById('speedVal').textContent = val + 's';
  socket.emit('update_speed', { speed: speed * 1000 });
}

function toggleLoop() {
  loopEnabled = !loopEnabled;
  document.getElementById('loopToggle').classList.toggle('on', loopEnabled);
  document.getElementById('loopBadge').style.opacity = loopEnabled ? '1' : '0.3';
  socket.emit('update_loop', { loop: loopEnabled });
}

function toggleTyping() {
  typingEnabled = !typingEnabled;
  document.getElementById('typingToggle').classList.toggle('on', typingEnabled);
  socket.emit('update_typing', { typing: typingEnabled });
}

function showModal() {
  document.getElementById('qrModal').classList.add('show');
  document.getElementById('qrWrap').innerHTML = '<div class="qr-loading"><div class="spinner"></div><span>QR bekleniyor...</span></div>';
}
function closeQR() { document.getElementById('qrModal').classList.remove('show'); }

function showToast(type, msg) {
  const c = document.getElementById('toasts'), t = document.createElement('div');
  t.className = 'toast ' + type;
  t.innerHTML = '<span>' + msg + '</span>';
  c.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transform='translateX(28px)'; t.style.transition='.3s'; setTimeout(() => t.remove(), 320); }, 3500);
}

function esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
</script>
</body>
</html>`;

app.get('/', (_req, res) => res.send(HTML));

function createClient(accountId) {
  const client = new Client({
    authStrategy: new LocalAuth({ clientId: accountId, dataPath: sessionsDir }),
    puppeteer: {
      headless: true,
      args: ['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage',
             '--disable-accelerated-2d-canvas','--no-first-run','--no-zygote',
             '--single-process','--disable-gpu'],
    },
  });

  accounts[accountId] = { client, status: 'connecting', name: null, phone: null };

  client.on('qr', async (qr) => {
    try {
      const dataUrl = await qrcode.toDataURL(qr, { width: 300, margin: 2 });
      io.emit('qr', { accountId, qr: dataUrl });
    } catch (_e) {}
  });

  client.on('ready', async () => {
    const info = client.info;
    accounts[accountId].status = 'connected';
    accounts[accountId].name = info.pushname || '';
    accounts[accountId].phone = info.wid.user || '';
    io.emit('account_ready', { accountId, name: info.pushname, phone: info.wid.user });
    broadcastAccounts();
  });

  client.on('authenticated', () => {
    accounts[accountId].status = 'connecting';
    broadcastAccounts();
  });

  client.on('auth_failure', (msg) => {
    accounts[accountId].status = 'disconnected';
    broadcastAccounts();
    io.emit('error_msg', { message: 'Kimlik doğrulama başarısız: ' + msg });
  });

  client.on('disconnected', () => {
    accounts[accountId].status = 'disconnected';
    io.emit('account_disconnected', { accountId });
    broadcastAccounts();
  });

  client.initialize().catch((e) => {
    accounts[accountId].status = 'disconnected';
    broadcastAccounts();
    io.emit('error_msg', { message: 'Başlatılamadı: ' + e.message });
  });
}

function broadcastAccounts() {
  const safe = {};
  for (const [id, acc] of Object.entries(accounts)) {
    safe[id] = { status: acc.status, name: acc.name, phone: acc.phone };
  }
  io.emit('accounts', safe);
}

async function runCampaign() {
  const s = campaignState;
  s.stopFlag = false;
  const client = accounts[s.accountId]?.client;
  if (!client) {
    io.emit('error_msg', { message: 'Hesap bulunamadı veya bağlantı yok' });
    s.running = false;
    return;
  }
  do {
    for (let mi = 0; mi < s.messages.length; mi++) {
      if (s.stopFlag) { io.emit('campaign_stopped'); return; }
      const text = s.messages[mi];
      io.emit('msg_status', { msgIndex: mi, status: 'sending', current: mi+1, total: s.messages.length, loop: s.loopCount, sent: s.totalSent });
      for (let ti = 0; ti < s.targets.length; ti++) {
        if (s.stopFlag) { io.emit('campaign_stopped'); return; }
        try {
          const chat = await client.getChatById(s.targets[ti]);
          if (s.typing) {
            await chat.sendStateTyping();
            await sleep(Math.min(Math.max(text.length * 45, 800), 4000));
            await chat.clearState();
          }
          await chat.sendMessage(text);
          s.totalSent++;
        } catch (_e) {}
        if (ti < s.targets.length - 1) { await sleepCheck(Math.max(s.speed/2, 800), s); if (s.stopFlag) { io.emit('campaign_stopped'); return; } }
      }
      io.emit('msg_status', { msgIndex: mi, status: 'sent', current: mi+1, total: s.messages.length, loop: s.loopCount, sent: s.totalSent });
      if (mi < s.messages.length - 1) { await sleepCheck(s.speed, s); if (s.stopFlag) { io.emit('campaign_stopped'); return; } }
    }
    s.loopCount++;
    io.emit('campaign_done', { loop: s.loopCount, sent: s.totalSent });
    if (s.loop && !s.stopFlag) await sleepCheck(s.speed, s);
  } while (s.loop && !s.stopFlag);
  s.running = false;
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function sleepCheck(ms, state) {
  const step = 150; let elapsed = 0;
  while (elapsed < ms) {
    if (state.stopFlag) return;
    await sleep(Math.min(step, ms - elapsed));
    elapsed += step;
  }
}

io.on('connection', (socket) => {
  socket.on('get_accounts', () => broadcastAccounts());
  socket.on('add_account', () => {
    accountCounter++;
    createClient('acc_' + Date.now() + '_' + accountCounter);
    broadcastAccounts();
  });
  socket.on('remove_account', async ({ accountId }) => {
    const acc = accounts[accountId];
    if (acc) { try { await acc.client.destroy(); } catch (_e) {} delete accounts[accountId]; }
    broadcastAccounts();
  });
  socket.on('get_chats', async ({ accountId }) => {
    const acc = accounts[accountId];
    if (!acc || acc.status !== 'connected') { socket.emit('error_msg', { message: 'Hesap bağlı değil' }); return; }
    try {
      const raw = await acc.client.getChats();
      socket.emit('chats', { accountId, chats: raw.filter(c => c.name).map(c => ({ id: c.id._serialized, name: c.name, isGroup: c.isGroup })).sort((a,b) => a.isGroup===b.isGroup ? a.name.localeCompare(b.name,'tr') : a.isGroup ? -1 : 1) });
    } catch (e) { socket.emit('error_msg', { message: 'Sohbetler alınamadı: ' + e.message }); }
  });
  socket.on('start_campaign', ({ accountId, messages, targets, speed, loop, typing }) => {
    if (campaignState.running) { socket.emit('error_msg', { message: 'Kampanya zaten çalışıyor' }); return; }
    campaignState = { running: true, accountId, messages, targets, speed: speed||5000, loop: loop!==false, typing: typing!==false, totalSent: 0, loopCount: 0, stopFlag: false };
    runCampaign();
  });
  socket.on('stop_campaign', () => { campaignState.stopFlag = true; campaignState.running = false; });
  socket.on('update_speed', ({ speed }) => { campaignState.speed = speed; });
  socket.on('update_loop', ({ loop }) => { campaignState.loop = loop; });
  socket.on('update_typing', ({ typing }) => { campaignState.typing = typing; });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log('✅ WP Sender çalışıyor: http://localhost:' + PORT);
});