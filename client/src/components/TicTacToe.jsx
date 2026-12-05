import { useState, useEffect, useRef } from 'react';
import PixelSprite from './PixelSprite';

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

    for (const idx of empty) {
        const copy = [...board];
        copy[idx] = 'O';
        if (checkWinner(copy)?.winner === 'O') return idx;
    }

    for (const idx of empty) {
        const copy = [...board];
        copy[idx] = 'X';
        if (checkWinner(copy)?.winner === 'X') return idx;
    }

    if (!board[4]) return 4;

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
    const [santaPopup, setSantaPopup] = useState(false);
    const popperTimerRef = useRef(null);

    const result = checkWinner(board);
    const friendlyMode = gamesSinceUserWin >= 4;

    useEffect(() => {
        return () => {
            if (popperTimerRef.current) clearTimeout(popperTimerRef.current);
        };
    }, []);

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

            // First pop pixel Santa from the side saying "HO HO HO!", then trigger popper confetti
            setSantaPopup(true);
            if (popperTimerRef.current) clearTimeout(popperTimerRef.current);
            popperTimerRef.current = setTimeout(() => {
                window.X8?.flash?.();
                window.X8?.confetti?.rain?.(1800);
            }, 550);
        } else if (nextResult?.winner === 'draw') {
            setScores((s) => ({ ...s, draws: s.draws + 1 }));
            setGamesSinceUserWin((g) => g + 1);
        } else {
            setIsPlayerTurn(false);
        }
    };

    const resetGame = () => {
        if (popperTimerRef.current) clearTimeout(popperTimerRef.current);
        setSantaPopup(false);
        setBoard(Array(9).fill(null));
        setIsPlayerTurn(true);
    };

    let statusText = isPlayerTurn ? 'Your Turn (X)' : 'Elfs are thinking...';
    if (result?.winner === 'X') statusText = 'You Won!';
    else if (result?.winner === 'O') statusText = 'Elfs Won!';
    else if (result?.winner === 'draw') statusText = "It's a Draw!";

    return (
        <>
            <div className="x8-window max-w-md mx-auto">
                <div className="x8-window__bar">
                    <span className="flex items-center gap-2">
                        <PixelSprite name="star" scale={2} />
                        <span>TicTacToe_vs_Elfs.exe</span>
                    </span>
                    <span className="x8-window__dots" aria-hidden="true"><i /><i /><i /></span>
                </div>

                <div className="x8-window__body space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-base" style={{ color: 'var(--x8-ink)' }}>
                            Waiting for pairing — play vs Elfs!
                        </span>
                        <button
                            type="button"
                            onClick={resetGame}
                            className="x8-btn x8-btn--sm x8-btn--night shrink-0"
                        >
                            Reset
                        </button>
                    </div>

                    {/* Scoreboard */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="x8-stat py-2 px-1">
                            <span className="x8-stat__value" style={{ fontSize: '18px', color: 'var(--x8-red-hi)' }}>{scores.player}</span>
                            <span className="x8-stat__label">You (X)</span>
                        </div>
                        <div className="x8-stat py-2 px-1">
                            <span className="x8-stat__value" style={{ fontSize: '18px', color: 'var(--x8-ice)' }}>{scores.draws}</span>
                            <span className="x8-stat__label">Draws</span>
                        </div>
                        <div className="x8-stat py-2 px-1">
                            <span className="x8-stat__value" style={{ fontSize: '18px', color: 'var(--x8-green-hi)' }}>{scores.elfs}</span>
                            <span className="x8-stat__label">Elfs (O)</span>
                        </div>
                    </div>

                    <div className="text-center x8-h3" style={{ color: 'var(--x8-ink)' }}>
                        {statusText}
                    </div>

                    {/* 3x3 Board */}
                    <div className="grid grid-cols-3 gap-3 max-w-[240px] mx-auto pb-1">
                        {board.map((cell, idx) => {
                            const isWinningCell = result?.line?.includes(idx);
                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleCellClick(idx)}
                                    disabled={Boolean(cell) || Boolean(result) || !isPlayerTurn}
                                    className="x8-px aspect-square flex items-center justify-center transition"
                                    style={{
                                        '--bd': isWinningCell ? 'var(--x8-gold)' : 'var(--x8-ink)',
                                        background: isWinningCell ? 'var(--x8-gold-hi)' : 'var(--x8-night-800)',
                                        fontFamily: 'var(--x8-font-display)',
                                        fontSize: '20px',
                                        color: cell === 'X' ? 'var(--x8-red-hi)' : 'var(--x8-green-hi)',
                                        cursor: cell || result || !isPlayerTurn ? 'default' : 'pointer',
                                    }}
                                >
                                    {cell || ''}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Pixel Santa side pop-up saying "Ho Ho Ho!" when user wins */}
            {santaPopup && (
                <div
                    className="fixed right-2 sm:right-3 bottom-20 z-50 santa-pop-in flex items-end gap-2 max-w-[calc(100vw-16px)]"
                    role="status"
                >
                    <div
                        className="x8-px p-3 space-y-1"
                        style={{
                            '--bd': 'var(--x8-gold)',
                            background: 'var(--x8-cream)',
                            color: 'var(--x8-ink)',
                        }}
                    >
                        <div className="x8-h4" style={{ color: 'var(--x8-red)', marginBottom: 0 }}>
                            HO HO HO!
                        </div>
                        <div className="text-sm font-bold">You beat the Elfs!</div>
                        <button
                            type="button"
                            onClick={() => setSantaPopup(false)}
                            className="x8-btn x8-btn--sm x8-btn--night mt-1"
                        >
                            Nice!
                        </button>
                    </div>
                    <div className="x8-card p-2 shrink-0">
                        <PixelSprite name="santa" scale={4} className="x8-sprite--bob" />
                    </div>
                </div>
            )}
        </>
    );
}
