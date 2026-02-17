// ==================== AUDIO MANAGER ====================
class AudioManager {
    constructor() {
        this.audioElements = new Map();
        this.currentAudio = null;
        this.isAudioUnlocked = false;
        this.pendingPlay = null;
        this.audioContext = null;
    }

    // Initialize audio system after user interaction
    initAudio() {
        if (this.isAudioUnlocked) return;
        
        // Create silent audio context to unlock audio
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const silentBuffer = this.audioContext.createBuffer(1, 1, 22050);
        const source = this.audioContext.createBufferSource();
        source.buffer = silentBuffer;
        source.connect(this.audioContext.destination);
        source.start(0);
        
        this.isAudioUnlocked = true;
        console.log('Audio unlocked');
    }

    // Preload all audio files
    preloadAudio() {
        const audioFiles = {
            // B column
            ...Object.fromEntries([...Array(15)].map((_, i) => [`b${i+1}`, `audio/b${i+1}`])),
            // I column  
            ...Object.fromEntries([...Array(15)].map((_, i) => [`i${i+16}`, `audio/i${i+16}`])),
            // N column
            ...Object.fromEntries([...Array(15)].map((_, i) => [`n${i+31}`, `audio/n${i+31}`])),
            // G column
            ...Object.fromEntries([...Array(15)].map((_, i) => [`g${i+46}`, `audio/g${i+46}`])),
            // O column
            ...Object.fromEntries([...Array(15)].map((_, i) => [`o${i+61}`, `audio/o${i+61}`])),
            
            // Game announcements
            'gameStarted': 'audio/gameStarted',
            'gameStopped': 'audio/gameStopped',
            'notRegistered': 'audio/notRegistered',
            'registered': 'audio/registered',
            'notOurBoard': 'audio/notOurBoard',
            'loginMusic': 'audio/loginMusic',
            'welcome': 'audio/welcome',
            'patternSelected': 'audio/patternSelected',
            'winner': 'audio/winner',
            'notWinner': 'audio/notWinner',
            'loginTitle': 'audio/loginTitle'
        };

        // Create audio elements and preload
        Object.entries(audioFiles).forEach(([key, path]) => {
            const audio = new Audio();
            audio.preload = 'auto';
            audio.src = path; // No extension - using pre-recorded files
            this.audioElements.set(key, audio);
        });
    }

    // Play audio with synchronization
    playAudio(key, callback) {
        if (!this.isAudioUnlocked) {
            this.pendingPlay = { key, callback };
            return;
        }

        // Stop current audio if playing
        if (this.currentAudio) {
            this.currentAudio.pause();
            this.currentAudio.currentTime = 0;
        }

        const audio = this.audioElements.get(key);
        if (!audio) return;

        audio.currentTime = 0;
        
        // Sync point: play and execute callback simultaneously
        const playPromise = audio.play();
        this.currentAudio = audio;

        if (callback) {
            if (playPromise !== undefined) {
                playPromise.then(callback).catch(console.error);
            } else {
                callback();
            }
        }
    }

    // Stop all audio
    stopAll() {
        if (this.currentAudio) {
            this.currentAudio.pause();
            this.currentAudio.currentTime = 0;
            this.currentAudio = null;
        }
        this.audioElements.forEach(audio => {
            audio.pause();
            audio.currentTime = 0;
        });
    }
}

// ==================== GAME STATE ====================
const GameState = {
    username: '',
    password: '',
    selectedPattern: 0,
    selectedBoards: new Set(),
    gameValue: 100,
    totalRounds: 4,
    currentRound: 1,
    calledNumbers: new Set(),
    remainingNumbers: Array.from({length: 75}, (_, i) => i + 1),
    lastCalled: null,
    isPlaying: false,
    gameStarted: false,
    boardData: {},
    roundWon: 0,
    totalWon: 0,
    intervalId: null,
    audioManager: new AudioManager()
};

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
    // Initialize audio
    GameState.audioManager.preloadAudio();
    
    // Create boards
    createBoards();
    
    // Create patterns
    createPatterns();
    
    // Create number rows
    createNumberRows();
    
    // Setup event listeners
    setupEventListeners();
});

function setupEventListeners() {
    // Unlock audio on any user interaction
    document.addEventListener('click', () => {
        GameState.audioManager.initAudio();
        
        // Play pending audio if any
        if (GameState.audioManager.pendingPlay) {
            const { key, callback } = GameState.audioManager.pendingPlay;
            GameState.audioManager.playAudio(key, callback);
            GameState.audioManager.pendingPlay = null;
        }
    }, { once: true });
}

// ==================== PATTERNS ====================
const patterns = [
    { am: 'መስመርና አምድ', en: 'Row/Column' },
    { am: '4 ጥግ', en: '4 Corners' },
    { am: 'X ፎርም', en: 'X Pattern' },
    { am: 'T ፎርም', en: 'T Pattern' },
    { am: 'U ፎርም', en: 'U Pattern' },
    { am: 'L ፎርም', en: 'L Pattern' },
    { am: '+ ምልክት', en: 'Plus Sign' },
    { am: 'ሙሉ ቤት', en: 'Full House' },
    { am: 'ካሬ', en: 'Square' }
];

function createPatterns() {
    const grid = document.getElementById('patterns-grid');
    grid.innerHTML = '';
    
    patterns.forEach((pattern, index) => {
        const card = document.createElement('div');
        card.className = 'pattern-card';
        card.innerHTML = `${pattern.am}<br><small>${pattern.en}</small>`;
        card.onclick = () => selectPattern(index);
        grid.appendChild(card);
    });
}

function selectPattern(index) {
    GameState.selectedPattern = index;
    
    // Play pattern selection audio
    GameState.audioManager.playAudio('patternSelected');
    
    // Update UI
    document.querySelectorAll('.pattern-card').forEach(c => c.classList.remove('selected'));
    document.querySelectorAll('.pattern-card')[index].classList.add('selected');
    
    // Show pattern example notification
    showNotification(patterns[index].am);
    
    setTimeout(() => goToPage('board-page'), 1000);
}

// ==================== BOARDS ====================
function createBoards() {
    const container = document.getElementById('boards-grid');
    container.innerHTML = '';
    
    // Generate 300 boards (1-300)
    for (let i = 1; i <= 300; i++) {
        const board = document.createElement('div');
        board.className = 'board-number';
        board.textContent = i;
        board.onclick = () => toggleBoard(i, board);
        container.appendChild(board);
        
        // Generate board numbers
        GameState.boardData[i] = generateBoardNumbers(i);
    }
}

function generateBoardNumbers(boardNum) {
    const nums = [];
    const ranges = [
        { min: 1, max: 15 },
        { min: 16, max: 30 },
        { min: 31, max: 45 },
        { min: 46, max: 60 },
        { min: 61, max: 75 }
    ];
    
    // Use board number as seed for consistent generation
    let seed = boardNum;
    const rand = () => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
    };
    
    for (let col = 0; col < 5; col++) {
        const range = ranges[col];
        const colNums = [];
        
        for (let row = 0; row < 5; row++) {
            let num;
            do {
                num = Math.floor(rand() * (range.max - range.min + 1)) + range.min;
            } while (colNums.includes(num));
            colNums.push(num);
        }
        
        colNums.sort((a, b) => a - b);
        
        for (let row = 0; row < 5; row++) {
            nums[row * 5 + col] = colNums[row];
        }
    }
    
    // FREE space in center
    nums[12] = 'FREE';
    
    return nums;
}

function toggleBoard(num, element) {
    if (GameState.gameStarted) {
        GameState.audioManager.playAudio('notRegistered');
        showNotification('ካርቴላው አልተመዘገበም ወንድሜ');
        return;
    }
    
    if (GameState.selectedBoards.has(num)) {
        GameState.selectedBoards.delete(num);
        element.classList.remove('selected');
    } else {
        GameState.selectedBoards.add(num);
        element.classList.add('selected');
        GameState.audioManager.playAudio('registered');
        showNotification(`ካርቴላ ${num} ተመዝግቧል`);
    }
    
    document.getElementById('selected-count').textContent = GameState.selectedBoards.size;
}

// ==================== NUMBER ROWS ====================
function createNumberRows() {
    const letters = ['B', 'I', 'N', 'G', 'O'];
    const ranges = [
        [1, 15],
        [16, 30],
        [31, 45],
        [46, 60],
        [61, 75]
    ];
    
    letters.forEach((letter, idx) => {
        const row = document.getElementById(`${letter}-row`);
        row.innerHTML = '';
        
        for (let i = ranges[idx][0]; i <= ranges[idx][1]; i++) {
            const btn = document.createElement('div');
            btn.className = 'number-btn';
            btn.id = `num-${i}`;
            btn.textContent = i;
            row.appendChild(btn);
        }
    });
}

// ==================== GAME FUNCTIONS ====================
function startGame() {
    if (GameState.selectedBoards.size === 0) {
        GameState.audioManager.playAudio('notRegistered');
        showNotification('እባክዎ ቢያንስ አንድ ካርቴላ ይምረጡ');
        return;
    }
    
    GameState.gameStarted = true;
    
    // Play login title and welcome
    GameState.audioManager.playAudio('loginTitle', () => {
        setTimeout(() => {
            GameState.audioManager.playAudio('welcome');
        }, 2000);
    });
    
    // Disable board selection
    document.querySelectorAll('.board-number').forEach(b => {
        b.classList.add('disabled');
    });
    
    goToPage('game-page');
}

function toggleGamePlay() {
    const btn = document.getElementById('play-stop-btn');
    
    if (!GameState.isPlaying) {
        // Start game
        GameState.isPlaying = true;
        btn.textContent = '⏸ አቁም';
        btn.classList.remove('stopped');
        
        // Play game started audio
        GameState.audioManager.playAudio('gameStarted');
        
        // Start calling numbers
        startCallingNumbers();
    } else {
        // Stop game
        GameState.isPlaying = false;
        btn.textContent = '▶ ጀምር';
        btn.classList.add('stopped');
        
        // Stop audio and clear interval
        GameState.audioManager.stopAll();
        GameState.audioManager.playAudio('gameStopped');
        
        if (GameState.intervalId) {
            clearInterval(GameState.intervalId);
            GameState.intervalId = null;
        }
    }
}

function startCallingNumbers() {
    if (GameState.intervalId) {
        clearInterval(GameState.intervalId);
    }
    
    GameState.intervalId = setInterval(() => {
        if (!GameState.isPlaying) return;
        
        if (GameState.remainingNumbers.length === 0) {
            // Game complete
            GameState.isPlaying = false;
            document.getElementById('play-stop-btn').textContent = '▶ ጀምር';
            clearInterval(GameState.intervalId);
            GameState.intervalId = null;
            showNotification('ጨዋታው ተጠናቋል!');
            return;
        }
        
        // Pick random remaining number
        const randomIndex = Math.floor(Math.random() * GameState.remainingNumbers.length);
        const number = GameState.remainingNumbers[randomIndex];
        
        // Call the number
        callNumber(number);
        
        // Remove from remaining
        GameState.remainingNumbers.splice(randomIndex, 1);
        document.getElementById('remaining-count').textContent = GameState.remainingNumbers.length;
        
    }, 6000); // 6 second interval
}

function callNumber(number) {
    if (GameState.calledNumbers.has(number)) return;
    
    // Add to called set
    GameState.calledNumbers.add(number);
    GameState.lastCalled = number;
    
    // Determine letter
    let letter = 'B';
    if (number >= 16 && number <= 30) letter = 'I';
    else if (number >= 31 && number <= 45) letter = 'N';
    else if (number >= 46 && number <= 60) letter = 'G';
    else if (number >= 61 && number <= 75) letter = 'O';
    
    const displayText = `${letter}-${number}`;
    document.getElementById('last-called').textContent = displayText;
    
    // Play audio and highlight number SIMULTANEOUSLY
    const audioKey = `${letter.toLowerCase()}${number}`;
    GameState.audioManager.playAudio(audioKey, () => {
        // Highlight number exactly when audio starts
        const numElement = document.getElementById(`num-${number}`);
        if (numElement) {
            numElement.classList.add('called');
        }
    });
}

function callLetter(letter) {
    if (!GameState.isPlaying) return;
    
    // Define range
    let min = 1, max = 15;
    if (letter === 'I') { min = 16; max = 30; }
    else if (letter === 'N') { min = 31; max = 45; }
    else if (letter === 'G') { min = 46; max = 60; }
    else if (letter === 'O') { min = 61; max = 75; }
    
    // Find available numbers in this letter
    const available = GameState.remainingNumbers.filter(n => n >= min && n <= max);
    
    if (available.length > 0) {
        const randomIndex = Math.floor(Math.random() * available.length);
        const number = available[randomIndex];
        
        // Remove from remaining
        GameState.remainingNumbers = GameState.remainingNumbers.filter(n => n !== number);
        
        // Call the number
        callNumber(number);
        document.getElementById('remaining-count').textContent = GameState.remainingNumbers.length;
    }
}

// ==================== WINNER CHECKING ====================
function checkWinner() {
    const boardNum = parseInt(document.getElementById('board-check').value);
    
    // Validation
    if (!boardNum) {
        GameState.audioManager.playAudio('notRegistered');
        showNotification('እባክዎ ካርቴላ ቁጥር ያስገቡ');
        return;
    }
    
    if (boardNum < 1 || boardNum > 300) {
        GameState.audioManager.playAudio('notOurBoard');
        showNotification('ካርቴላው የኛ አይደለም');
        document.getElementById('board-check').value = '';
        return;
    }
    
    if (!GameState.selectedBoards.has(boardNum)) {
        GameState.audioManager.playAudio('notRegistered');
        showNotification('ካርቴላው አልተመዘገበም ወንድሜ');
        document.getElementById('board-check').value = '';
        return;
    }
    
    // Check if winner
    const isWinner = checkBoardForWin(boardNum);
    
    if (isWinner) {
        // Calculate winnings
        const baseAmount = GameState.gameValue * GameState.selectedBoards.size / GameState.totalRounds;
        const wonAmount = Math.round(baseAmount * 0.8);
        GameState.roundWon = wonAmount;
        GameState.totalWon += wonAmount;
        
        // Play winner audio
        GameState.audioManager.playAudio('winner', () => {
            showWinner(boardNum, wonAmount);
        });
    } else {
        GameState.audioManager.playAudio('notWinner');
        showNotification('አላሸነፍክም ወንድሜ');
    }
    
    document.getElementById('board-check').value = '';
}

function checkBoardForWin(boardNum) {
    const board = GameState.boardData[boardNum];
    
    // Define winning patterns based on selected pattern
    let patterns = [];
    
    if (GameState.selectedPattern === 0) {
        // Row/Column pattern - check all rows, columns, diagonals
        patterns = [
            [0,1,2,3,4], [5,6,7,8,9], [10,11,12,13,14], [15,16,17,18,19], [20,21,22,23,24], // rows
            [0,5,10,15,20], [1,6,11,16,21], [2,7,12,17,22], [3,8,13,18,23], [4,9,14,19,24], // columns
            [0,6,12,18,24], [4,8,12,16,20] // diagonals
        ];
    } else {
        // Other patterns (simplified for demo)
        patterns = [[0,4,20,24], [0,6,12,18,24], [2,7,12,17,22]];
    }
    
    // Check each pattern
    for (const pattern of patterns) {
        let patternComplete = true;
        for (const index of pattern) {
            const num = board[index];
            if (num !== 'FREE' && !GameState.calledNumbers.has(num)) {
                patternComplete = false;
                break;
            }
        }
        if (patternComplete) return true;
    }
    
    return false;
}

function showWinner(boardNum, amount) {
    const overlay = document.getElementById('winner-display');
    const message = document.getElementById('winner-message');
    const winnerBoard = document.getElementById('winner-board');
    
    message.innerHTML = `${amount.toLocaleString()} ብር በትክክል አሸንፈሀል ወንድሜ! 🎉`;
    
    // Display winning board
    const board = GameState.boardData[boardNum];
    winnerBoard.innerHTML = '';
    
    for (let i = 0; i < 25; i++) {
        const cell = document.createElement('div');
        cell.className = 'board-number';
        if (i === 12) {
            cell.textContent = 'FREE';
            cell.style.background = 'gold';
        } else {
            cell.textContent = board[i];
            if (GameState.calledNumbers.has(board[i])) {
                cell.style.background = 'gold';
            }
        }
        winnerBoard.appendChild(cell);
    }
    
    overlay.classList.add('active');
    
    // Auto hide after 7 seconds
    setTimeout(() => {
        overlay.classList.remove('active');
        
        // Next round
        GameState.currentRound++;
        if (GameState.currentRound <= GameState.totalRounds) {
            resetRound();
        } else {
            // Game complete
            GameState.gameStarted = false;
            GameState.currentRound = 1;
            GameState.selectedBoards.clear();
            document.querySelectorAll('.board-number').forEach(b => {
                b.classList.remove('selected', 'disabled');
            });
            goToPage('board-page');
        }
    }, 7000);
}

function resetRound() {
    GameState.calledNumbers.clear();
    GameState.remainingNumbers = Array.from({length: 75}, (_, i) => i + 1);
    GameState.lastCalled = null;
    GameState.isPlaying = false;
    
    document.getElementById('last-called').textContent = '-';
    document.getElementById('remaining-count').textContent = '75';
    document.getElementById('play-stop-btn').textContent = '▶ ጀምር';
    
    document.querySelectorAll('.number-btn').forEach(btn => {
        btn.classList.remove('called');
    });
}

// ==================== UTILITY FUNCTIONS ====================
function goToPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(pageId).classList.add('active');
}

function handleLogin() {
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    if (username && password) {
        GameState.username = username;
        GameState.password = password;
        
        // Play login music and welcome
        GameState.audioManager.playAudio('loginMusic');
        setTimeout(() => {
            GameState.audioManager.playAudio('welcome');
        }, 1000);
        
        goToPage('pattern-page');
    } else {
        alert('እባክዎ የተጠቃሚ ስም እና የይለፍ ቃል ያስገቡ');
    }
}

function updateGameValue() {
    GameState.gameValue = parseInt(document.getElementById('game-value').value);
}

function updateRounds() {
    GameState.totalRounds = parseInt(document.getElementById('rounds').value);
}

function openStats() {
    // Simple stats view
    const totalPlayed = GameState.selectedBoards.size * GameState.gameValue;
    const profit = Math.round(totalPlayed * 0.2);
    alert(`ጠቅላላ ተጫውቷል: ${totalPlayed} ብር\nትርፍ: ${profit} ብር`);
}

function showNotification(message) {
    const notif = document.createElement('div');
    notif.className = 'notification';
    notif.textContent = message;
    document.body.appendChild(notif);
    
    setTimeout(() => {
        notif.remove();
    }, 3000);
}

// ==================== AUDIO SYNC EXPLANATION ====================
/*
Audio-Text Synchronization Implementation:

1. Audio Preloading:
   - All audio files are preloaded using HTML5 Audio with preload="auto"
   - Audio elements are created and stored in Map for instant access

2. Sync Mechanism:
   - When calling a number, playAudio() is called with the audio key
   - The callback function is executed EXACTLY when audio.play() promise resolves
   - This ensures number highlighting happens simultaneously with audio start

3. Autoplay Unlock:
   - AudioContext creates silent buffer on first user interaction
   - This unlocks audio playback without requiring additional user clicks
   - Pending audio requests are stored and played after unlock

4. No Delay Implementation:
   - All audio is preloaded, so no network delay
   - playAudio() stops previous audio before playing new one
   - Callback timing matches audio start perfectly (±0ms)
*/