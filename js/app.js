const STORAGE_KEY = 'push100_v1';
const TOTAL_DAYS = 100;

let state = {
    completed: {}, 
    date: new Date().toISOString().split('T')[0],
    notificationFlag: false,
    lastReminderDate: "",
    totalPushups: 0,
    exercise: "Отжимания",
    restTime: 60,
    voiceEnabled: true
};

let session = {
    currentDay: 1,
    currentSet: 1,
    sets: [],
    restTimer: null,
    restTimeLeft: 60
};

// --- АУДИО И ГОЛОС ---
let audioCtx;
function initAudio() { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
function playTone(freq, duration, repeat = 1, interval = 0) {
    if (!audioCtx) return;
    for (let i = 0; i < repeat; i++) {
        setTimeout(() => {
            const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
            osc.type = 'sine'; osc.frequency.value = freq; osc.connect(gain); gain.connect(audioCtx.destination);
            gain.gain.setValueAtTime(0, audioCtx.currentTime);
            gain.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
            osc.start(audioCtx.currentTime); osc.stop(audioCtx.currentTime + duration);
        }, i * interval * 1000);
    }
}
const sounds = {
    startEnd: () => playTone(660, 0.1, 3, 0.15),
    restEnd: () => playTone(880, 0.2, 3, 0.09),
    dayComplete: () => playTone(1046, 0.2, 4, 0.15)
};

// --- ГОЛОСОВОЙ ПОМОЩНИК ---
function speak(text) {
    if (!state.voiceEnabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel(); // Останавливаем предыдущую фразу
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ru-RU';
    utterance.rate = 1.1;
    window.speechSynthesis.speak(utterance);
}

// --- ЛОГИКА ДАННЫХ ---
function loadState() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) state = { ...state, ...JSON.parse(saved) };
    updateUI();
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function getCurrentDay() { return Math.min(Object.keys(state.completed).length + 1, TOTAL_DAYS); }

function calculateTargets(day) {
    const target = Math.round(30 + (day - 1) * 70 / 99);
    const s1 = Math.round(target * 0.3); const s2 = Math.round(target * 0.25);
    const s3 = Math.round(target * 0.25); const s4 = target - s1 - s2 - s3;
    return [s1, s2, s3, s4];
}

// --- UI УПРАВЛЕНИЕ ---
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

function renderHistory() {
    const list = document.getElementById('history-list');
    list.innerHTML = '';
    const currentDay = getCurrentDay();
    // Показываем историю от текущего дня назад
    for (let i = 1; i < currentDay; i++) {
        const isDone = state.completed[i] ? true : false;
        const div = document.createElement('div');
        div.className = `history-item ${isDone ? 'done' : 'missed'}`;
        div.innerHTML = `<span>День ${i}</span> <span>${isDone ? '✅ Выполнен' : '❌ Пропущен'}</span>`;
        list.appendChild(div);
    }
    if (list.innerHTML === '') list.innerHTML = '<p style="text-align:center; color:#666; padding: 20px;">Пока нет истории</p>';
}

function updateUI() {
    const currentDay = getCurrentDay();
    document.getElementById('day-display').textContent = `День: ${currentDay > TOTAL_DAYS ? TOTAL_DAYS : currentDay}/${TOTAL_DAYS} 🔥`;
    document.getElementById('total-pushups').textContent = `Всего сделано: ${state.totalPushups || 0}`;
    document.getElementById('idle-unit').textContent = `${state.exercise.toLowerCase()} сегодня`;
    
    document.getElementById('exercise-select').value = state.exercise;
    document.getElementById('rest-time-select').value = state.restTime;
    document.getElementById('toggle-voice').checked = state.voiceEnabled;

    const progressPercent = (Object.keys(state.completed).length / TOTAL_DAYS) * 100;
    document.getElementById('progress-bar').style.width = `${progressPercent}%`;

    if (Object.keys(state.completed).length >= TOTAL_DAYS) {
        showScreen('screen-finished');
        return;
    }

    const targets = calculateTargets(currentDay);
    document.getElementById('idle-total').textContent = targets.reduce((a, b) => a + b, 0);
    document.getElementById('idle-sets').textContent = `Подходы: ${targets.join(' + ')}`;
    showScreen('screen-idle');
}

// --- ТРЕНИРОВКА ---
function startWorkout() {
    initAudio();
    session.currentDay = getCurrentDay();
    session.sets = calculateTargets(session.currentDay);
    session.currentSet = 1;
    showWorkScreen();
}

function showWorkScreen() {
    document.getElementById('work-set-num').textContent = `Подход ${session.currentSet}/4`;
    const target = session.sets[session.currentSet - 1];
    document.getElementById('work-target').textContent = target;
    showScreen('screen-work');
    sounds.startEnd();
    speak(`Подход ${session.currentSet}. ${target} раз.`);
}

function completeSet() {
    if (navigator.vibrate) navigator.vibrate(200);
    sounds.startEnd();
    
    if (session.currentSet < 4) {
        session.currentSet++;
        startRestTimer(state.restTime);
        showScreen('screen-rest');
    } else {
        finishDay();
    }
}

function startRestTimer(seconds) {
    session.restTimeLeft = seconds;
    document.getElementById('rest-timer').textContent = session.restTimeLeft;
    speak(`Отдых ${seconds} секунд`);
    
    if (session.restTimer) clearInterval(session.restTimer);
    session.restTimer = setInterval(() => {
        session.restTimeLeft--;
        document.getElementById('rest-timer').textContent = session.restTimeLeft;
        if (session.restTimeLeft <= 0) {
            clearInterval(session.restTimer);
            endRest();
        }
    }, 1000);
}

function endRest() {
    if (navigator.vibrate) navigator.vibrate([100, 100, 100]);
    sounds.restEnd();
    showWorkScreen();
}

function finishDay() {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 500]);
    const todayTotal = session.sets.reduce((a, b) => a + b, 0);
    state.totalPushups = (state.totalPushups || 0) + todayTotal; 
    state.completed[session.currentDay] = true;
    state.date = new Date().toISOString().split('T')[0];
    saveState();
    
    sounds.dayComplete();
    speak(`День ${session.currentDay} выполнен! Отличная работа.`);
    
    document.getElementById('done-text').textContent = `День ${session.currentDay} выполнен!`;
    showScreen('screen-done');
    updateUI(); 
}

// --- НАПОМИНАНИЯ ---
function initNotifications() {
    const toggle = document.getElementById('toggle-notifications');
    toggle.checked = state.notificationFlag;
    toggle.addEventListener('change', async (e) => {
        if (e.target.checked) {
            if (!("Notification" in window)) { e.target.checked = false; return; }
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') { e.target.checked = false; return; }
            state.notificationFlag = true;
        } else { state.notificationFlag = false; }
        saveState();
    });
}

function checkReminders() {
    setInterval(() => {
        if (!state.notificationFlag) return;
        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];
        if (now.getHours() >= 10 && now.getHours() < 21) {
            const currentDay = getCurrentDay();
            if (!state.completed[currentDay] && state.lastReminderDate !== todayStr) {
                const total = calculateTargets(currentDay).reduce((a, b) => a + b, 0);
                if ("Notification" in window && Notification.permission === "granted") {
                    new Notification("Тренировка", { body: `День ${currentDay}: ${state.exercise} - ${total} раз`, icon: "icon-192.png" });
                    state.lastReminderDate = todayStr; saveState();
                }
            }
        }
    }, 60000); 
}

// --- СБРОС ---
function resetProgress() {
    if (confirm("Вы уверены, что хотите сбросить весь прогресс?")) {
        localStorage.removeItem(STORAGE_KEY); location.reload();
    }
}

// --- ИНИЦИАЛИЗАЦИЯ ---
document.addEventListener('DOMContentLoaded', () => {
    loadState();
    initNotifications();
    checkReminders();

    document.getElementById('exercise-select').addEventListener('change', (e) => { state.exercise = e.target.value; saveState(); updateUI(); });
    document.getElementById('rest-time-select').addEventListener('change', (e) => { state.restTime = parseInt(e.target.value); saveState(); });
    document.getElementById('toggle-voice').addEventListener('change', (e) => { state.voiceEnabled = e.target.checked; saveState(); if(state.voiceEnabled) speak("Голос включен"); });
    
    document.getElementById('btn-start').addEventListener('click', startWorkout);
    document.getElementById('btn-done-set').addEventListener('click', completeSet);
    document.getElementById('btn-next-day').addEventListener('click', () => updateUI());
    document.getElementById('btn-skip-rest').addEventListener('click', () => { if (session.restTimer) clearInterval(session.restTimer); endRest(); });
    
    // Кнопки истории
    document.getElementById('btn-history').addEventListener('click', () => { renderHistory(); showScreen('screen-history'); });
    document.getElementById('btn-close-history').addEventListener('click', () => updateUI());
    
    document.getElementById('btn-reset').addEventListener('click', resetProgress);

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').catch(err => console.log('SW registration failed', err));
    }
});
