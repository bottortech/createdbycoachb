"use client";

import { useEffect, useRef } from "react";
import { MAZE_CELL, MAZE_ORIGIN, MAZE_SIZE, MAZE_WALL, cellAt, type Maze } from "@/lib/maze";
import type { CharacterOutState } from "./CharacterController";

interface Props {
  maze: Maze;
  characterStateRef: React.RefObject<CharacterOutState>;
  collectedCoins: number[];
  size: number; // css px
}

/**
 * Explored-map overlay: starts dark and fills in each cell you walk through
 * (fog of war), with the hedges around it, your position and heading, any
 * coins you've seen but not picked up, and the center once you've spotted
 * it. North (into the maze) is up.
 */
export default function MazeMiniMap({ maze, characterStateRef, collectedCoins, size }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const visited = useRef<Set<string>>(new Set());
  const collectedRef = useRef(collectedCoins);
  useEffect(() => {
    collectedRef.current = collectedCoins;
  }, [collectedCoins]);

  useEffect(() => {
    visited.current = new Set();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext("2d")!;
    const span = MAZE_SIZE * MAZE_CELL;
    const pad = 6;
    const k = (size - pad * 2) / span; // px per metre
    const px = (x: number) => pad + (x - MAZE_ORIGIN[0]) * k;
    const pz = (z: number) => pad + (z - MAZE_ORIGIN[1]) * k;
    const seen = (c: number, r: number) =>
      [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => visited.current.has(`${c + dc},${r + dr}`) && cellOpen(maze, c, r, c + dc, r + dr));

    const draw = () => {
      const p = characterStateRef.current?.position;
      if (p) {
        const cell = cellAt(p.x, p.z);
        if (cell) visited.current.add(`${cell[0]},${cell[1]}`);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = "rgba(8,10,8,0.82)";
      ctx.fillRect(0, 0, size, size);

      // Explored cells (their floor), clipped region for hedges.
      ctx.save();
      ctx.beginPath();
      for (const key of visited.current) {
        const [c, r] = key.split(",").map(Number);
        const x0 = MAZE_ORIGIN[0] + c * MAZE_CELL - MAZE_WALL;
        const z0 = MAZE_ORIGIN[1] + r * MAZE_CELL - MAZE_WALL;
        ctx.rect(px(x0), pz(z0), (MAZE_CELL + MAZE_WALL * 2) * k, (MAZE_CELL + MAZE_WALL * 2) * k);
      }
      ctx.fillStyle = "rgba(170,155,120,0.35)";
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = "#4f8f43";
      for (const b of maze.hedges) ctx.fillRect(px(b.minX), pz(b.minZ), Math.max(1, (b.maxX - b.minX) * k), Math.max(1, (b.maxZ - b.minZ) * k));
      ctx.restore();

      // Coins and the center, once their cell (or a neighbour) is explored.
      maze.coins.forEach(([c, r], i) => {
        if (collectedRef.current.includes(i) || !seen(c, r)) return;
        ctx.fillStyle = "#f2c94c";
        ctx.beginPath();
        ctx.arc(px(MAZE_ORIGIN[0] + (c + 0.5) * MAZE_CELL), pz(MAZE_ORIGIN[1] + (r + 0.5) * MAZE_CELL), 3, 0, Math.PI * 2);
        ctx.fill();
      });
      const [gc, gr] = maze.goal.cell;
      if (seen(gc, gr)) {
        ctx.fillStyle = "#ffd27a";
        const gx = px(maze.goal.pos[0]);
        const gy = pz(maze.goal.pos[2]);
        ctx.beginPath();
        ctx.moveTo(gx, gy - 5);
        ctx.lineTo(gx + 4, gy);
        ctx.lineTo(gx, gy + 5);
        ctx.lineTo(gx - 4, gy);
        ctx.closePath();
        ctx.fill();
      }

      // You: a dot with a heading tick.
      if (p) {
        const x = Math.min(size - 3, Math.max(3, px(p.x)));
        const y = Math.min(size - 3, Math.max(3, pz(p.z)));
        const yaw = characterStateRef.current?.yaw ?? 0;
        ctx.strokeStyle = "#9fe8ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - Math.sin(yaw) * 7, y - Math.cos(yaw) * 7);
        ctx.stroke();
        ctx.fillStyle = "#9fe8ff";
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    draw();
    const id = setInterval(draw, 200);
    return () => clearInterval(id);
  }, [maze, characterStateRef, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="rounded-lg border border-gallery-accent/40 shadow-lg"
      aria-label="Explored map of the maze"
    />
  );
}

/** True if cells (c,r) and (c2,r2) are the same or connected with no hedge between. */
function cellOpen(maze: Maze, c: number, r: number, c2: number, r2: number): boolean {
  if (c2 < 0 || r2 < 0 || c2 >= MAZE_SIZE || r2 >= MAZE_SIZE) return false;
  if (c === c2 && r === r2) return true;
  if (c === c2) return r2 < r ? !maze.north[r][c] : !maze.north[r2][c];
  return c2 < c ? !maze.west[r][c] : !maze.west[r][c2];
}
