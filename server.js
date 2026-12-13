const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Oýun sazlamalary (10 setir x 14 sütün, daşynda 1 öýjük boş ýer)
const ROWS = 10;
const COLS = 14;
const EMOJIS = ['🥚', '🍎', '💎', '⭐', '🍉', '🍇', '🍒', '🍋', '🔔', '🍀', '🔥', '👑', '🍓', '🍍'];

let board = [];
let players = {}; // { socketId: { name, score } }

// Täze oýun tagtasyny döretmek
function initBoard() {
    let tiles = [];
    const totalInner = (ROWS - 2) * (COLS - 2); // 8 x 12 = 96 öýjük (48 jübüt)
    for (let i = 0; i < totalInner / 2; i++) {
        const icon = EMOJIS[i % EMOJIS.length];
        tiles.push(icon, icon);
    }
    // Garyşdyrmak (Shuffle)
    for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }

    board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    let idx = 0;
    for (let r = 1; r < ROWS - 1; r++) {
        for (let c = 1; c < COLS - 1; c++) {
            board[r][c] = tiles[idx++];
        }
    }
}

// Lianliankan ýol tapmak algoritmi (BFS - iň köpi 2 öwrüm)
function findPath(r1, c1, r2, c2) {
    if (r1 === r2 && c1 === c2) return null;
    if (!board[r1][c1] || board[r1][c1] !== board[r2][c2]) return null;

    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]]; // Ýokary, aşak, çep, sag
    // Queue: [r, c, dirIndex, turns, path]
    let queue = [];
    let visited = Array.from({ length: ROWS }, () =>
        Array.from({ length: COLS }, () => Array(4).fill(3))
    );

    for (let d = 0; d < 4; d++) {
        visited[r1][c1][d] = 0;
        queue.push([r1, c1, d, 0, [[r1, c1]]]);
    }

    while (queue.length > 0) {
        const [r, c, dir, turns, currentPath] = queue.shift();

        for (let nd = 0; nd < 4; nd++) {
            const nTurns = (dir === nd) ? turns : turns + 1;
            if (nTurns > 2) continue;

            const nr = r + dirs[nd][0];
            const nc = c + dirs[nd][1];

            if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;

            // Maksada ýetdikmi?
            if (nr === r2 && nc === c2) {
                return [...currentPath, [nr, nc]];
            }

            // Diňe boş öýjüklerden geçip bolýar
            if (board[nr][nc] === null && visited[nr][nc][nd] > nTurns) {
                visited[nr][nc][nd] = nTurns;
                queue.push([nr, nc, nd, nTurns, [...currentPath, [nr, nc]]]);
            }
        }
    }
    return null;
}

// Tagtada galan şekilleri barlamak
function isBoardEmpty() {
    for (let r = 1; r < ROWS - 1; r++) {
        for (let c = 1; c < COLS - 1; c++) {
            if (board[r][c] !== null) return false;
        }
    }
    return true;
}

initBoard();

io.on('connection', (socket) => {
    socket.on('join', (playerName) => {
        const cleanName = (playerName || 'Oýunçy').substring(0, 15);
        players[socket.id] = { name: cleanName, score: 0 };
        socket.emit('init', { board, players });
        io.emit('playersUpdate', players);
    });

    socket.on('matchAttempt', ({ p1, p2 }) => {
        if (!players[socket.id]) return;
        const pathResult = findPath(p1.r, p1.c, p2.r, p2.c);

        if (pathResult) {
            const matchedIcon = board[p1.r][p1.c];
            board[p1.r][p1.c] = null;
            board[p2.r][p2.c] = null;
            players[socket.id].score += 10;

            io.emit('matched', {
                p1,
                p2,
                path: pathResult,
                player: players[socket.id].name,
                icon: matchedIcon,
                players
            });

            if (isBoardEmpty()) {
                setTimeout(() => {
                    initBoard();
                    io.emit('newRound', { board });
                }, 1500);
            }
        }
    });

    socket.on('resetBoard', () => {
        initBoard();
        io.emit('newRound', { board });
    });

    socket.on('disconnect', () => {
        delete players[socket.id];
        io.emit('playersUpdate', players);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Oýun serweri işläp başlady: http://localhost:${PORT}`);
});
