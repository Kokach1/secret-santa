import { useState, useEffect } from 'react';
import { RotateCcw, Gamepad2 } from 'lucide-react';

const WIN_LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
];

function checkWinner(board) {
    for (const [a, b, c] of WIN_LINES) {
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return { winner: board[a], line: [a, b, c] };
        }
    }
    if (board.every(Boolean)) {
        return { winner: 'draw', line: [] };
    }
    return null;
}

function chooseElfsMove(board, friendlyMode) {
    const empty = board.map((v, i) => (v ? null : i)).filter((v) => v !== null);
    if (empty.length === 0) return -1;

    // On every 5th game without a user win, Elfs play casually so the user can win
    if (friendlyMode) {
        const nonWinningMoves = empty.filter((idx) => {
            const copy = [...board];
            copy[idx] = 'O';
            return checkWinner(copy)?.winner !== 'O';
        });
        const nonBlockingMoves = nonWinningMoves.filter((idx) => {
            const copy = [...board];
            copy[idx] = 'X';
            return checkWinner(copy)?.winner !== 'X';
        });
        const pool = nonBlockingMoves.length > 0 ? nonBlockingMoves : nonWinningMoves.length > 0 ? nonWinningMoves : empty;
        return pool[Math.floor(Math.random() * pool.length)];
    }

    // 1. Win if possible
    for (const idx of empty) {
        const copy = [...board];
        copy[idx] = 'O';
        if (checkWinner(copy)?.winner === 'O') return idx;
    }

    // 2. Block player win
    for (const idx of empty) {
        const copy = [...board];
        copy[idx] = 'X';
        if (checkWinner(copy)?.winner === 'X') return idx;
    }

    // 3. Take center
    if (!board[4]) return 4;

    // 4. Take a corner
    const corners = [0, 2, 6, 8].filter((i) => !board[i]);
    if (corners.length > 0) {
        return corners[Math.floor(Math.random() * corners.length)];
    }

    return empty[Math.floor(Math.random() * empty.length)];
}

export default function TicTacToe() {
    const [board, setBoard] = useState(Array(9).fill(null));
    const [isPlayerTurn, setIsPlayerTurn] = useState(true);
    const [scores, setScores] = useState({ player: 0, elfs: 0, draws: 0 });
    const [gamesSinceUserWin, setGamesSinceUserWin] = useState(0);

    const result = checkWinner(board);
    const friendlyMode = gamesSinceUserWin >= 4;

    useEffect(() => {
        if (isPlayerTurn || result) return undefined;

        const timer = setTimeout(() => {
            const move = chooseElfsMove(board, friendlyMode);
            if (move !== -1) {
                setBoard((prev) => {
                    if (prev[move]) return prev;
                    const next = [...prev];
                    next[move] = 'O';
                    const nextResult = checkWinner(next);
                    if (nextResult?.winner === 'O') {
                        setScores((s) => ({ ...s, elfs: s.elfs + 1 }));
                        setGamesSinceUserWin((g) => g + 1);
                    } else if (nextResult?.winner === 'draw') {
                        setScores((s) => ({ ...s, draws: s.draws + 1 }));
                        setGamesSinceUserWin((g) => g + 1);
                    }
                    return next;
                });
                setIsPlayerTurn(true);
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [isPlayerTurn, board, result, friendlyMode]);

    const handleCellClick = (index) => {
        if (!isPlayerTurn || board[index] || result) return;

        const next = [...board];
        next[index] = 'X';
        setBoard(next);

        const nextResult = checkWinner(next);
        if (nextResult?.winner === 'X') {
            setScores((s) => ({ ...s, player: s.player + 1 }));
            setGamesSinceUserWin(0);
        } else if (nextResult?.winner === 'draw') {
            setScores((s) => ({ ...s, draws: s.draws + 1 }));
            setGamesSinceUserWin((g) => g + 1);
        } else {
            setIsPlayerTurn(false);
        }
    };

    const resetGame = () => {
        setBoard(Array(9).fill(null));
        setIsPlayerTurn(true);
    };

    let statusText = isPlayerTurn ? 'Your Turn (X)' : 'Elfs are thinking...';
    if (result?.winner === 'X') statusText = 'You Won! 🎉';
    else if (result?.winner === 'O') statusText = 'Elfs Won! 🧝';
    else if (result?.winner === 'draw') statusText = "It's a Draw!";

    return (
        <div className="bg-white rounded-2xl shadow-md p-5 sm:p-6 border-t-4 border-christmas-green max-w-md mx-auto">
            <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                    <Gamepad2 className="w-5 h-5 text-christmas-red" /> Holiday Tic-Tac-Toe
                </h3>
                <button
                    type="button"
                    onClick={resetGame}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 px-2.5 py-1.5 rounded-lg transition"
                >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
            </div>

            <p className="text-xs text-gray-500 mb-4">
                Pairing hasn&apos;t started yet — play against the Elfs while you wait!
            </p>

            {/* Scoreboard */}
            <div className="grid grid-cols-3 gap-2 mb-4 text-center text-xs">
                <div className="bg-red-50 border border-red-100 rounded-lg py-1.5">
                    <div className="text-gray-500">You (X)</div>
                    <div className="font-bold text-christmas-red text-base">{scores.player}</div>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg py-1.5">
                    <div className="text-gray-500">Draws</div>
                    <div className="font-bold text-gray-700 text-base">{scores.draws}</div>
                </div>
                <div className="bg-green-50 border border-green-100 rounded-lg py-1.5">
                    <div className="text-gray-500">Elfs (O)</div>
                    <div className="font-bold text-christmas-green text-base">{scores.elfs}</div>
                </div>
            </div>

            <div className="text-center text-sm font-semibold text-gray-700 mb-3">
                {statusText}
            </div>

            {/* 3x3 Board */}
            <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto">
                {board.map((cell, idx) => {
                    const isWinningCell = result?.line?.includes(idx);
                    return (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => handleCellClick(idx)}
                            disabled={Boolean(cell) || Boolean(result) || !isPlayerTurn}
                            className={`aspect-square rounded-xl text-2xl font-bold flex items-center justify-center border-2 transition ${
                                isWinningCell
                                    ? 'bg-yellow-100 border-christmas-gold'
                                    : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                            } ${cell === 'X' ? 'text-christmas-red' : 'text-christmas-green'} disabled:cursor-default`}
                        >
                            {cell}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
