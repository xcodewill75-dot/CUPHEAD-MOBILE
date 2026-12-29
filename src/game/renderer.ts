import { BotanicPanicEngine } from './engine';
import {
  BG_GARDEN_URL,
  ChaunceyState,
  DirtMound,
  EnemyProjectile,
  GROUND_Y,
  OllieState,
  PlayerBullet,
  PlayerState,
  RadishState,
  SalState,
  VIRTUAL_H,
  VIRTUAL_W,
} from './types';

const INK = '#1a120d';

interface GrassTuft {
  x: number;
  y: number;
  h: number;
  blades: number;
  phase: number;
  tint: string;
}

interface Pebble {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  color: string;
}

export class BotanicPanicRenderer {
  private bgImage: HTMLImageElement | null = null;
  private bgLoaded = false;
  private grainCanvas: HTMLCanvasElement;
  private hitCanvas: HTMLCanvasElement;
  private hitCtx: CanvasRenderingContext2D | null;
  private pollen: Array<{ x: number; y: number; r: number; spd: number; phase: number }> = [];
  private clouds: Array<{ x: number; y: number; w: number; h: number; spd: number }> = [];
  private tufts: GrassTuft[] = [];
  private pebbles: Pebble[] = [];

  constructor() {
    this.grainCanvas = this.createGrainTile();
    // Generous offscreen silhouette buffer so Chauncey's hands & frond hair never clip
    this.hitCanvas = document.createElement('canvas');
    this.hitCanvas.width = 580;
    this.hitCanvas.height = 660;
    this.hitCtx = this.hitCanvas.getContext('2d');

    const img = new Image();
    img.src = BG_GARDEN_URL;
    img.onload = () => {
      this.bgImage = img;
      this.bgLoaded = true;
    };

    for (let i = 0; i < 28; i++) {
      this.pollen.push({
        x: Math.random() * VIRTUAL_W,
        y: 65 + Math.random() * 520,
        r: 1.5 + Math.random() * 2.8,
        spd: 14 + Math.random() * 24,
        phase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < 5; i++) {
      this.clouds.push({
        x: i * 310 + Math.random() * 80,
        y: 58 + Math.random() * 115,
        w: 150 + Math.random() * 120,
        h: 34 + Math.random() * 22,
        spd: 8 + Math.random() * 8,
      });
    }

    const tuftColors = ['#4d7c32', '#5f913d', '#3e6627', '#6c9c43'];
    for (let i = 0; i < 26; i++) {
      this.tufts.push({
        x: 18 + i * 50 + (Math.random() - 0.5) * 26,
        y: GROUND_Y + 26 + Math.random() * 58,
        h: 16 + Math.random() * 18,
        blades: 3 + (Math.random() > 0.5 ? 1 : 0),
        phase: Math.random() * Math.PI * 2,
        tint: tuftColors[i % tuftColors.length],
      });
    }

    const pebColors = ['#694324', '#4d2f18', '#835834', '#5c3a1f'];
    for (let i = 0; i < 34; i++) {
      this.pebbles.push({
        x: Math.random() * VIRTUAL_W,
        y: GROUND_Y + 8 + Math.random() * 76,
        rx: 5 + Math.random() * 10,
        ry: 2.5 + Math.random() * 4.5,
        rot: (Math.random() - 0.5) * 0.5,
        color: pebColors[i % pebColors.length],
      });
    }
  }

  private createGrainTile(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    if (g) {
      const img = g.createImageData(256, 256);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() > 0.5 ? 255 : 0;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = Math.max(0, v - 24);
        img.data[i + 3] = Math.random() * 26;
      }
      g.putImageData(img, 0, 0);
    }
    return c;
  }

  // Stepped 12fps hand-drawn cel-boil timing like authentic 1930s animation
  private cel(t: number): number {
    return Math.floor(t * 12) / 12;
  }

  private boil(t: number, seed: number, amp = 1.15): number {
    const frame = Math.floor(t * 12);
    return Math.sin(frame * 12.9898 + seed * 78.233) * amp;
  }

  public render(ctx: CanvasRenderingContext2D, engine: BotanicPanicEngine) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const sx = engine.shakeMag > 0.2 ? (Math.random() - 0.5) * engine.shakeMag * 2 : 0;
    const sy = engine.shakeMag > 0.2 ? (Math.random() - 0.5) * engine.shakeMag * 2 : 0;
    // Tiny authentic 1930s film gate weave
    const weaveX = engine.settings.filmGrain ? Math.sin(engine.worldTime * 2.3) * 0.5 : 0;
    const weaveY = engine.settings.filmGrain ? Math.sin(engine.worldTime * 3.1) * 0.85 : 0;
    ctx.translate(sx + weaveX, sy + weaveY);

    // 1. Hand-painted garden background + atmospheric sunbeams & clouds
    this.drawBackground(ctx, engine);

    // 2. Back dirt mound + Chauncey Chantenay (towers menacingly behind the garden bed!)
    if (engine.chauncey.active) {
      this.drawChauncey(ctx, engine.chauncey, engine.worldTime);
    }
    this.drawDirtMound(ctx, engine.mounds[0], engine.worldTime, '#4e2f17', '#7b4d27', true);

    // 3. Drifting sunlit pollen motes
    this.drawPollen(ctx, engine.worldTime);

    // 4. Ollie Bulb + roaring tear rivers
    if (engine.ollie.active) {
      this.drawOllieBackStreams(ctx, engine.ollie, engine.worldTime);
      this.drawOllie(ctx, engine.ollie, engine.worldTime);
    }
    this.drawDirtMound(ctx, engine.mounds[2], engine.worldTime, '#482b15', '#764924', false);

    // 5. Sal Spudder
    if (engine.sal.active) {
      this.drawSal(ctx, engine.sal, engine.worldTime);
    }
    this.drawDirtMound(ctx, engine.mounds[1], engine.worldTime, '#462a14', '#724622', false);

    // 6. Grounded foreground soil details (pebbles & subtle tilled rows)
    this.drawGroundDetails(ctx, engine.worldTime);

    // 7. Secret Horace Radish
    if (engine.radish.active) {
      this.drawRadish(ctx, engine.radish, engine.worldTime);
    }

    // 8. Cuphead Player (or rising translucent ghost soul on death!)
    if (engine.playerDead) {
      this.drawPlayerGhost(ctx, engine.player, engine.deathTimer, engine.worldTime);
    } else {
      this.drawPlayerShadow(ctx, engine.player);
      this.drawPlayer(ctx, engine.player, engine.worldTime);
      if (engine.player.superBeamTimer > 0) {
        this.drawSuperBeam(ctx, engine.player, engine.worldTime);
      }
    }

    // 9. Player bullets
    for (const b of engine.playerBullets) {
      this.drawPlayerBullet(ctx, b, engine.worldTime);
    }

    // 10. Enemy projectiles
    for (const pr of engine.enemyProjectiles) {
      this.drawEnemyProjectile(ctx, pr, engine.worldTime);
    }

    // 11. Particles (smoke, dirt, sparks, comic stars, explosions, parry rings)
    this.drawParticles(ctx, engine);

    // 12. Subtle foreground swaying grass framing bottom corners (authentic multiplane depth!)
    this.drawForegroundGrass(ctx, engine.worldTime);

    ctx.restore();

    // 13. Impact screen flash
    if (engine.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = engine.flashAlpha;
      ctx.fillStyle = engine.flashColor;
      ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
      ctx.restore();
    }

    // 14. 1930s film grain, subtle scratch lines, flicker & warm vignette
    this.drawFilmEffects(ctx, engine);

    // 15. Authentic cartoon iris wipe transition
    if (engine.irisProgress < 0.995) {
      this.drawIris(ctx, engine.irisProgress);
    }
  }

  private drawBackground(ctx: CanvasRenderingContext2D, engine: BotanicPanicEngine) {
    const t = engine.worldTime;

    if (this.bgLoaded && this.bgImage) {
      ctx.drawImage(this.bgImage, 0, 0, VIRTUAL_W, VIRTUAL_H);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, 540);
      sky.addColorStop(0, '#96cfd4');
      sky.addColorStop(0.65, '#f4ebd0');
      sky.addColorStop(1, '#f9f0c9');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, VIRTUAL_W, 540);
      ctx.fillStyle = '#6c4625';
      ctx.fillRect(0, 540, VIRTUAL_W, 180);
    }

    // Soft drifting translucent 1930s cloud sheen across upper sky
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 232, 0.24)';
    for (const c of this.clouds) {
      const cx = ((c.x + t * c.spd) % (VIRTUAL_W + c.w * 2)) - c.w;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - c.w * 0.25, c.y + 6, c.w * 0.28, c.h * 0.4, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + c.w * 0.24, c.y + 5, c.w * 0.3, c.h * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Warm diagonal sunlight shafts
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rayAlpha = engine.chauncey.active ? 0.04 : 0.075;
    for (let i = 0; i < 3; i++) {
      const rx = 240 + i * 320 + Math.sin(t * 0.35 + i) * 18;
      const g = ctx.createLinearGradient(rx, 0, rx - 140, 560);
      g.addColorStop(0, `rgba(255, 244, 195, ${rayAlpha})`);
      g.addColorStop(1, 'rgba(255, 244, 195, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(rx - 55, 0);
      ctx.lineTo(rx + 65, 0);
      ctx.lineTo(rx - 140, 560);
      ctx.lineTo(rx - 280, 560);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Dramatic psychic dusk tint during Chauncey phase!
    if (engine.chauncey.active && engine.phase !== 'KNOCKOUT') {
      const tintAlpha = 0.16 * engine.chauncey.emergeProgress + engine.chauncey.thirdEyeOpen * 0.14;
      ctx.save();
      const dusk = ctx.createLinearGradient(0, 0, 0, VIRTUAL_H);
      dusk.addColorStop(0, `rgba(88, 28, 118, ${tintAlpha.toFixed(3)})`);
      dusk.addColorStop(0.65, `rgba(148, 48, 128, ${(tintAlpha * 0.7).toFixed(3)})`);
      dusk.addColorStop(1, 'rgba(42, 18, 52, 0.08)');
      ctx.fillStyle = dusk;
      ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
      ctx.restore();

      // Hypnotic rotating aura behind Chauncey during beam charge/fire
      if (engine.chauncey.thirdEyeOpen > 0.1) {
        const cx = engine.chauncey.x;
        const cy = engine.chauncey.y - 260;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 0.9);
        ctx.globalAlpha = 0.16 * engine.chauncey.thirdEyeOpen;
        ctx.fillStyle = '#ff72df';
        for (let i = 0; i < 12; i++) {
          ctx.rotate(Math.PI / 6);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-28, -420);
          ctx.lineTo(28, -420);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  private drawGroundDetails(ctx: CanvasRenderingContext2D, t: number) {
    ctx.save();
    // Subtle dark-brown soil line grounding the play plane
    ctx.strokeStyle = 'rgba(26, 18, 13, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 5);
    ctx.quadraticCurveTo(VIRTUAL_W * 0.3, GROUND_Y + 2, VIRTUAL_W * 0.55, GROUND_Y + 7);
    ctx.quadraticCurveTo(VIRTUAL_W * 0.8, GROUND_Y + 3, VIRTUAL_W, GROUND_Y + 6);
    ctx.stroke();

    // Hand-inked pebbles scattered across the garden soil
    for (const p of this.pebbles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = 'rgba(26, 18, 13, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Little subtle sway marks
    void t;
    ctx.restore();
  }

  private drawForegroundGrass(ctx: CanvasRenderingContext2D, t: number) {
    ctx.save();
    for (const tuft of this.tufts) {
      // Keep center play lane slightly clearer so Cuphead's feet read crisply
      if (tuft.x > 160 && tuft.x < VIRTUAL_W - 160 && tuft.y < GROUND_Y + 48) continue;
      const sway = Math.sin(t * 2.2 + tuft.phase) * 4;
      ctx.fillStyle = tuft.tint;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      for (let b = 0; b < tuft.blades; b++) {
        const offset = (b - (tuft.blades - 1) * 0.5) * 9;
        const bh = tuft.h * (b === 1 ? 1.15 : 0.85);
        ctx.beginPath();
        ctx.moveTo(tuft.x + offset - 4, tuft.y + 8);
        ctx.quadraticCurveTo(
          tuft.x + offset + sway * 0.6,
          tuft.y - bh * 0.5,
          tuft.x + offset + sway + (b - 1) * 5,
          tuft.y - bh
        );
        ctx.quadraticCurveTo(
          tuft.x + offset + 5 + sway * 0.4,
          tuft.y - bh * 0.4,
          tuft.x + offset + 5,
          tuft.y + 8
        );
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPollen(ctx: CanvasRenderingContext2D, t: number) {
    ctx.save();
    for (const p of this.pollen) {
      const x = ((p.x + t * p.spd) % (VIRTUAL_W + 40)) - 20;
      const y = p.y + Math.sin(t * 1.4 + p.phase) * 16;
      ctx.fillStyle = 'rgba(255, 248, 206, 0.52)';
      ctx.beginPath();
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDirtMound(
    ctx: CanvasRenderingContext2D,
    m: DirtMound,
    t: number,
    dark: string,
    light: string,
    isBack: boolean
  ) {
    const rx = m.rumble > 0 ? Math.sin(t * 58) * m.rumble * 5.5 : 0;
    const ry = m.rumble > 0 ? Math.cos(t * 47) * m.rumble * 2.5 : 0;
    ctx.save();
    ctx.translate(m.x + rx, m.y + ry);

    const hw = m.width * 0.5;
    // Soft contact shadow under mound
    ctx.fillStyle = 'rgba(20, 11, 5, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 22, hw * 1.06, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark crater opening behind lip when boss erupts
    if (m.openAmount > 0.04) {
      ctx.fillStyle = '#20130a';
      ctx.beginPath();
      ctx.ellipse(0, 2, hw * 0.84 * m.openAmount, isBack ? 24 : 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layered hand-inked mound lip with chunky clumps
    const grad = ctx.createLinearGradient(0, -m.height * 0.55, 0, 30);
    grad.addColorStop(0, '#926032');
    grad.addColorStop(0.55, light);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-hw, 18);
    ctx.bezierCurveTo(-hw * 0.92, -m.height * 0.42, -hw * 0.55, -m.height * 0.48, -hw * 0.28, -m.height * 0.22);
    ctx.bezierCurveTo(-hw * 0.08, -m.height * 0.58, hw * 0.14, -m.height * 0.56, hw * 0.3, -m.height * 0.24);
    ctx.bezierCurveTo(hw * 0.62, -m.height * 0.48, hw * 0.92, -m.height * 0.38, hw, 18);
    ctx.quadraticCurveTo(0, 36, -hw, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Highlight crest & dark soil clods
    ctx.fillStyle = 'rgba(205, 148, 86, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-hw * 0.54, -m.height * 0.2, 22, 6, -0.25, 0, Math.PI * 2);
    ctx.ellipse(hw * 0.05, -m.height * 0.28, 28, 7, 0.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = dark;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    [
      [-hw * 0.52, 8, 21, 10, -0.18],
      [hw * 0.46, 10, 24, 11, 0.14],
      [-2, 13, 28, 9.5, 0.04],
    ].forEach(([cx, cy, crx, cry, rot]) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, crx, cry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    ctx.restore();
  }

  // Helper to blit a crisp white silhouette hit-flash using the offscreen buffer
  private drawWithHitFlash(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    baseY: number,
    flash: number,
    drawFn: (g: CanvasRenderingContext2D) => void
  ) {
    if (flash <= 0.1 || !this.hitCtx) {
      ctx.save();
      ctx.translate(centerX, baseY);
      drawFn(ctx);
      ctx.restore();
      return;
    }

    const g = this.hitCtx;
    const bw = this.hitCanvas.width;
    const bh = this.hitCanvas.height;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, bw, bh);
    g.translate(bw * 0.5, bh - 50);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    drawFn(g);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(255, 252, 236, ${Math.min(0.72, flash * 0.72)})`;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillRect(0, 0, bw, bh);
    g.restore();

    ctx.drawImage(this.hitCanvas, centerX - bw * 0.5, baseY - (bh - 50));
  }

  // ==================== SAL SPUDDER ====================
  private drawSal(ctx: CanvasRenderingContext2D, s: SalState, t: number) {
    const ct = this.cel(t);
    ctx.save();
    ctx.beginPath();
    ctx.rect(s.x - 210, 0, 420, s.baseY + 10);
    ctx.clip();

    const offsetY = (1 - s.emergeProgress) * 280;
    const bob = s.action === 'idle' || s.action === 'recover' ? Math.sin(ct * 6) * 5 : 0;
    const dieShake = s.action === 'die' ? Math.sin(t * 58) * 10 : 0;
    const lean = s.action === 'windup' ? 0.08 : s.action === 'spit' ? -0.1 : -0.04;
    const b1 = this.boil(t, 1, 1.3);
    const b2 = this.boil(t, 2, 1.2);

    this.drawWithHitFlash(ctx, s.x + dieShake, s.baseY + offsetY + bob, s.hitFlash, (g) => {
      g.save();
      g.scale(s.squashX, s.squashY);
      g.rotate(lean);

      // Back dirt-crusted chunky cartoon arm
      const armLift = s.action === 'windup' ? -24 : s.mouthOpen > 0.2 ? 12 : Math.sin(ct * 5) * 9;
      g.fillStyle = '#8b572e';
      g.strokeStyle = INK;
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(76, -82 - armLift * 0.5, 34, 24, -0.35, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      // Main lumpy russet potato body with authentic forward bulge!
      const bodyGrad = g.createRadialGradient(-34, -172, 24, 6, -110, 175);
      bodyGrad.addColorStop(0, '#d89b5d');
      bodyGrad.addColorStop(0.45, '#b2753d');
      bodyGrad.addColorStop(0.85, '#865229');
      bodyGrad.addColorStop(1, '#643a1a');
      g.fillStyle = bodyGrad;
      g.strokeStyle = INK;
      g.lineWidth = 6.5;
      g.beginPath();
      g.moveTo(-92, 20);
      g.bezierCurveTo(-118 + b1, -74, -112, -184 + b2, -52, -230);
      g.bezierCurveTo(6, -264, 86, -242, 102, -168 + b1);
      g.bezierCurveTo(120, -90, 110, -24, 92, 20);
      g.closePath();
      g.fill();
      g.stroke();

      // Warm rim highlight on top-left curve (gouache sheen!)
      g.strokeStyle = 'rgba(255, 224, 170, 0.42)';
      g.lineWidth = 8;
      g.beginPath();
      g.arc(-28, -175, 58, Math.PI * 1.08, Math.PI * 1.6);
      g.stroke();

      // Potato eyes/dimples & dirt cracks
      g.fillStyle = '#5c3618';
      [
        [-58, -196, 8.5, 5],
        [46, -192, 10, 6.5],
        [68, -126, 8, 5.5],
        [56, -62, 10, 6],
        [-62, -46, 7.5, 4.5],
        [24, -220, 6.5, 4],
      ].forEach(([dx, dy, drx, dry]) => {
        g.beginPath();
        g.ellipse(dx, dy, drx, dry, 0.3, 0, Math.PI * 2);
        g.fill();
      });
      // Subtle soil smudge patches
      g.fillStyle = 'rgba(62, 36, 16, 0.38)';
      g.beginPath();
      g.ellipse(38, -28, 38, 18, 0.12, 0, Math.PI * 2);
      g.fill();

      // Expressive front chunky forearm fist!
      g.fillStyle = '#9e6536';
      g.strokeStyle = INK;
      g.lineWidth = 5.5;
      g.beginPath();
      g.ellipse(-88, -86 + armLift, 38, 25, 0.35 + (s.action === 'windup' ? -0.35 : 0), 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // Knuckle crease lines
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-104, -84 + armLift); g.lineTo(-96, -72 + armLift);
      g.moveTo(-90, -82 + armLift); g.lineTo(-82, -70 + armLift);
      g.stroke();

      // Little leafy green sprout bobbing on Sal's crown!
      g.save();
      g.translate(6, -242);
      g.rotate(Math.sin(ct * 5) * 0.16);
      g.strokeStyle = INK;
      g.lineWidth = 4.5;
      g.fillStyle = '#5c9f38';
      g.beginPath();
      g.moveTo(0, 6);
      g.quadraticCurveTo(-28, -32, -42, -10);
      g.quadraticCurveTo(-20, 6, 0, 6);
      g.moveTo(0, 6);
      g.quadraticCurveTo(20, -40, 42, -14);
      g.quadraticCurveTo(20, 4, 0, 6);
      g.fill();
      g.stroke();
      g.strokeStyle = '#9bd45d';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(-4, -2); g.lineTo(-28, -10);
      g.moveTo(4, -2); g.lineTo(26, -12);
      g.stroke();
      g.restore();

      // Expressive Cuphead eyes!
      const drawEye = (ex: number, ey: number, scx: number) => {
        g.fillStyle = '#fdf4db';
        g.strokeStyle = INK;
        g.lineWidth = 5;
        g.beginPath();
        g.ellipse(ex, ey, 23 * scx, 28, -0.06, 0, Math.PI * 2);
        g.fill();
        g.stroke();

        // Warm lower eyelid tint
        g.fillStyle = 'rgba(182, 130, 82, 0.25)';
        g.beginPath();
        g.ellipse(ex, ey + 15, 19 * scx, 11, 0, 0, Math.PI);
        g.fill();

        if (s.action === 'die') {
          g.strokeStyle = INK;
          g.lineWidth = 5;
          g.beginPath();
          g.moveTo(ex - 10, ey - 10); g.lineTo(ex + 10, ey + 10);
          g.moveTo(ex + 10, ey - 10); g.lineTo(ex - 10, ey + 10);
          g.stroke();
        } else {
          // Pie-cut black pupil looking left toward Cuphead
          const px = ex - 8 + (s.action === 'windup' ? 3 : 0);
          const py = ey + 2 + (s.mouthOpen > 0.2 ? -3 : 0);
          g.fillStyle = INK;
          g.beginPath();
          g.ellipse(px, py, 9.5, 13, 0, 0, Math.PI * 2);
          g.fill();
          // Pie notch
          g.fillStyle = '#fdf4db';
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + 9.5, py - 5);
          g.lineTo(px + 9.5, py + 4);
          g.closePath();
          g.fill();
          // Highlight
          g.fillStyle = '#fff';
          g.beginPath();
          g.arc(px - 3, py - 5, 3, 0, Math.PI * 2);
          g.fill();
        }
      };
      drawEye(-38, -148, 1.0);
      drawEye(12, -144, 0.94);

      // Thick grumpy/cocky bushy eyebrows
      const browTilt = s.action === 'windup' ? 12 : s.action === 'spit' ? -4 : 5;
      g.fillStyle = '#402411';
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-66, -172 - browTilt * 0.4);
      g.quadraticCurveTo(-36, -196, -8, -168 + browTilt * 0.5);
      g.lineTo(-14, -156 + browTilt * 0.5);
      g.quadraticCurveTo(-38, -176, -62, -162 - browTilt * 0.4);
      g.closePath();
      g.fill();
      g.stroke();

      g.beginPath();
      g.moveTo(-6, -166 + browTilt * 0.5);
      g.quadraticCurveTo(20, -192, 46, -168 - browTilt * 0.4);
      g.lineTo(39, -156 - browTilt * 0.4);
      g.quadraticCurveTo(18, -172, -1, -156 + browTilt * 0.5);
      g.closePath();
      g.fill();
      g.stroke();

      // Big bulbous potato nose with sheen
      g.fillStyle = '#bc7d45';
      g.strokeStyle = INK;
      g.lineWidth = 4.5;
      g.beginPath();
      g.ellipse(-30, -118, 25, 17, -0.12, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255, 224, 178, 0.45)';
      g.beginPath();
      g.ellipse(-36, -124, 10, 5, -0.2, 0, Math.PI * 2);
      g.fill();

      // Wide expressive spitting mouth with buckteeth & wagging tongue!
      const open = Math.max(s.mouthOpen, s.action === 'windup' ? 0.36 : 0.12);
      const mw = 40 + open * 16;
      const mh = 18 + open * 31;
      g.fillStyle = '#2d0e11';
      g.strokeStyle = INK;
      g.lineWidth = 5.5;
      g.beginPath();
      g.ellipse(-36, -74, mw, mh, -0.08, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      // Pink tongue (droops outside when KO!)
      g.fillStyle = '#e85d6b';
      g.strokeStyle = INK;
      g.lineWidth = 3;
      if (s.action === 'die') {
        g.beginPath();
        g.moveTo(-48, -68);
        g.bezierCurveTo(-56, -34, -22, -26, -16, -64);
        g.closePath();
        g.fill();
        g.stroke();
      } else {
        g.beginPath();
        g.ellipse(-28, -62 + open * 14, 24, 10 + open * 6, -0.08, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }

      // Iconic crooked cream buckteeth (with signature gap!)
      g.fillStyle = '#fff3d0';
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.fillRect(-56, -90 - open * 16, 16, 15);
      g.strokeRect(-56, -90 - open * 16, 16, 15);
      g.fillRect(-28, -93 - open * 16, 15, 14);
      g.strokeRect(-28, -93 - open * 16, 15, 14);
      // Lower stubby tooth
      g.fillRect(-46, -60 + open * 16, 13, 10);
      g.strokeRect(-46, -60 + open * 16, 13, 10);

      // Spitting recoil puff ring near mouth
      if (s.mouthOpen > 0.55) {
        g.strokeStyle = 'rgba(244, 224, 186, 0.85)';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(-84, -74, 20 + (1 - s.mouthOpen) * 26, Math.PI * 0.65, Math.PI * 1.35);
        g.stroke();
      }

      g.restore();
    });

    // Dizzy orbiting 5-point yellow stars when defeated!
    if (s.action === 'die') {
      for (let i = 0; i < 3; i++) {
        const a = t * 6.5 + (i * Math.PI * 2) / 3;
        const sx = s.x + Math.cos(a) * 60;
        const sy = s.baseY + offsetY - 252 + Math.sin(a) * 14;
        this.drawComicStar(ctx, sx, sy, 13, '#ffe45e', INK, t * 5 + i);
      }
    }

    ctx.restore();
  }

  // ==================== OLLIE BULB ====================
  private drawOllieBackStreams(ctx: CanvasRenderingContext2D, o: OllieState, t: number) {
    if (o.streamStrength <= 0.05) return;
    const str = o.streamStrength;
    ctx.save();
    for (const dir of [-1, 1] as const) {
      const startX = o.x + dir * 48;
      const startY = o.y - 144;
      const reach = 640 * str;
      const wobble = Math.sin(t * 22 + dir) * 10;

      // Outer ink silhouette of roaring waterfall river
      ctx.strokeStyle = INK;
      ctx.lineWidth = 58;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(
        startX + dir * reach * 0.34,
        startY - 46 + wobble,
        startX + dir * reach * 0.72,
        startY + 68,
        startX + dir * reach,
        GROUND_Y + 8
      );
      ctx.stroke();

      // Rich sky-cyan tear body
      ctx.strokeStyle = '#4fb6f2';
      ctx.lineWidth = 46;
      ctx.stroke();

      // Mid highlight band
      ctx.strokeStyle = '#8ad8ff';
      ctx.lineWidth = 26;
      ctx.stroke();

      // Fast rushing white foam streaks
      ctx.strokeStyle = '#edfaff';
      ctx.lineWidth = 10;
      ctx.setLineDash([28, 22]);
      ctx.lineDashOffset = -t * 340;
      ctx.stroke();
      ctx.setLineDash([]);

      // Ground churning splash foam puddle where stream crashes into the soil!
      const impactX = startX + dir * reach * 0.88;
      if (str > 0.45) {
        ctx.fillStyle = '#dcf5ff';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        for (let k = -1; k <= 1; k++) {
          const r = 18 + Math.sin(t * 20 + k * 2 + dir) * 6;
          ctx.beginPath();
          ctx.ellipse(impactX + k * 24, GROUND_Y + 4, r, r * 0.48, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  private drawOllie(ctx: CanvasRenderingContext2D, o: OllieState, t: number) {
    const ct = this.cel(t);
    ctx.save();
    ctx.beginPath();
    ctx.rect(o.x - 210, 0, 420, o.baseY + 10);
    ctx.clip();

    const offsetY = (1 - o.emergeProgress) * 280;
    const tremble = o.action === 'crying' ? Math.sin(t * 50) * 3.8 : 0;
    const bob = o.action === 'happy_wait' ? Math.sin(ct * 7) * 6 : 0;
    const b1 = this.boil(t, 3, 1.2);

    this.drawWithHitFlash(ctx, o.x + tremble, o.baseY + offsetY + bob, o.hitFlash, (g) => {
      g.save();
      g.scale(o.squashX, o.squashY);

      // Papery curled dry onion sprout crown!
      g.fillStyle = '#d4a66a';
      g.strokeStyle = INK;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-26, -206);
      g.bezierCurveTo(-60, -252, -46, -288, -14, -278);
      g.quadraticCurveTo(-2, -256, 8, -296);
      g.bezierCurveTo(36, -282, 52, -242, 24, -206);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = '#996c3a';
      g.lineWidth = 2.8;
      g.beginPath();
      g.moveTo(-8, -214); g.quadraticCurveTo(-18, -246, -12, -268);
      g.moveTo(6, -214); g.quadraticCurveTo(16, -252, 12, -278);
      g.stroke();

      // Peeling papery side skin curls
      g.fillStyle = '#d9b193';
      g.strokeStyle = INK;
      g.lineWidth = 4;
      [-1, 1].forEach((dir) => {
        g.beginPath();
        g.moveTo(dir * 86, -42);
        g.quadraticCurveTo(dir * 118, -72, dir * 108, -106);
        g.quadraticCurveTo(dir * 96, -86, dir * 84, -64);
        g.closePath();
        g.fill();
        g.stroke();
      });

      // Authentic mauve-to-cream pear-shaped onion body!
      const onionGrad = g.createLinearGradient(0, -220, 0, 20);
      onionGrad.addColorStop(0, '#fff4df');
      onionGrad.addColorStop(0.32, '#f0d8dc');
      onionGrad.addColorStop(0.68, '#d09ab9');
      onionGrad.addColorStop(1, '#985c8c');
      g.fillStyle = onionGrad;
      g.strokeStyle = INK;
      g.lineWidth = 6.5;
      g.beginPath();
      g.moveTo(-92, 16);
      g.bezierCurveTo(-124 + b1, -68, -106, -162, -28, -216);
      g.quadraticCurveTo(0, -232, 28, -216);
      g.bezierCurveTo(106, -162, 124 - b1, -68, 92, 16);
      g.closePath();
      g.fill();
      g.stroke();

      // Curved onion vertical skin stripes
      g.strokeStyle = 'rgba(116, 62, 108, 0.42)';
      g.lineWidth = 3.8;
      [-58, -26, 26, 58].forEach((rx) => {
        g.beginPath();
        g.moveTo(rx * 0.25, -212);
        g.bezierCurveTo(rx * 1.45, -135, rx * 1.38, -45, rx * 0.88, 12);
        g.stroke();
      });

      // Glossy top-left sheen
      g.fillStyle = 'rgba(255, 252, 240, 0.45)';
      g.beginPath();
      g.ellipse(-42, -158, 16, 34, 0.35, 0, Math.PI * 2);
      g.fill();

      // Rosy blush cheeks
      g.fillStyle =
        o.action === 'pacifist_exit'
          ? 'rgba(255, 92, 138, 0.72)'
          : 'rgba(235, 118, 142, 0.46)';
      g.beginPath();
      g.ellipse(-62, -102, 20, 11, -0.1, 0, Math.PI * 2);
      g.ellipse(62, -102, 20, 11, 0.1, 0, Math.PI * 2);
      g.fill();

      if (o.action === 'happy_wait' || o.action === 'emerge' || o.action === 'pacifist_exit') {
        // Cheerful waving gloved hands!
        const wave = Math.sin(ct * 11) * 16;
        [-1, 1].forEach((dir) => {
          g.save();
          g.translate(dir * 108, -96 + dir * wave);
          g.rotate(dir * (0.35 + Math.sin(ct * 11) * 0.2));
          g.fillStyle = '#fff6df';
          g.strokeStyle = INK;
          g.lineWidth = 4.5;
          g.beginPath();
          g.ellipse(0, 0, 20, 24, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.beginPath();
          g.moveTo(dir * -6, -18); g.lineTo(dir * -6, -4);
          g.moveTo(dir * 4, -20); g.lineTo(dir * 4, -6);
          g.stroke();
          g.restore();
        });

        // Happy wide eyes
        const blinking = Math.sin(t * 2.1) > 0.96;
        [-34, 34].forEach((ex) => {
          if (blinking) {
            g.strokeStyle = INK;
            g.lineWidth = 5;
            g.beginPath();
            g.arc(ex, -138, 16, Math.PI, 0);
            g.stroke();
          } else {
            g.fillStyle = '#ffffff';
            g.strokeStyle = INK;
            g.lineWidth = 4.5;
            g.beginPath();
            g.ellipse(ex, -138, 20, 26, 0, 0, Math.PI * 2);
            g.fill();
            g.stroke();
            g.fillStyle = INK;
            g.beginPath();
            g.ellipse(ex, -134, 9, 12, 0, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#fff';
            g.beginPath();
            g.arc(ex - 3.5, -139, 3.5, 0, Math.PI * 2);
            g.fill();
          }
        });

        // Sweet wide smile
        g.strokeStyle = INK;
        g.lineWidth = 5.5;
        g.beginPath();
        g.arc(0, -106, 30, 0.16 * Math.PI, 0.84 * Math.PI);
        g.stroke();
      } else {
        // Quivering huge tear-filled eyes!
        [-35, 35].forEach((ex) => {
          g.fillStyle = '#d4f2ff';
          g.strokeStyle = INK;
          g.lineWidth = 5.2;
          g.beginPath();
          g.ellipse(ex, -142, 28, 30, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();

          const qx = Math.sin(t * 36 + ex) * 1.8;
          g.fillStyle = '#2fa2ea';
          g.beginPath();
          g.ellipse(ex + qx, -136, 15, 16, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = INK;
          g.beginPath();
          g.arc(ex + qx, -135, 7, 0, Math.PI * 2);
          g.fill();

          // Multiple glistening tear highlights
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(ex - 9, -152, 6, 0, Math.PI * 2);
          g.arc(ex + 8, -124, 3.5, 0, Math.PI * 2);
          g.fill();
        });

        // Worried arched eyebrows
        g.strokeStyle = INK;
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(-60, -172); g.quadraticCurveTo(-36, -190, -14, -180);
        g.moveTo(60, -172); g.quadraticCurveTo(36, -190, 14, -180);
        g.stroke();

        // Trembling wailing mouth with uvula & tongue!
        const mw = 48 + Math.sin(t * 18) * 4;
        const mh = 32 + Math.cos(t * 16) * 5;
        g.fillStyle = '#5c1428';
        g.strokeStyle = INK;
        g.lineWidth = 5.5;
        g.beginPath();
        g.ellipse(0, -80, mw, mh, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();

        g.fillStyle = '#f26a82';
        g.beginPath();
        g.ellipse(0, -60, 26, 13, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff5dc';
        g.fillRect(-20, -104, 40, 10);

        // Pulsing translucent snot bubble!
        if (o.snotSize > 2) {
          g.fillStyle = 'rgba(176, 232, 255, 0.72)';
          g.strokeStyle = '#3282b8';
          g.lineWidth = 3.2;
          g.beginPath();
          g.arc(17, -110, o.snotSize, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillStyle = 'rgba(255, 255, 255, 0.85)';
          g.beginPath();
          g.arc(12, -116, o.snotSize * 0.28, 0, Math.PI * 2);
          g.fill();
        }
      }

      g.restore();
    });

    // Sparkles around happy spared Ollie!
    if (o.action === 'pacifist_exit') {
      for (let i = 0; i < 4; i++) {
        const a = t * 5 + i * 1.57;
        this.drawComicStar(
          ctx,
          o.x + Math.cos(a) * 112,
          o.baseY + offsetY - 140 + Math.sin(a) * 44,
          14,
          '#fff08a',
          INK,
          t * 4 + i
        );
      }
    }

    ctx.restore();
  }

  // ==================== CHAUNCEY CHANTENAY ====================
  private drawChauncey(ctx: CanvasRenderingContext2D, c: ChaunceyState, t: number) {
    const ct = this.cel(t);
    const offsetY = (1 - c.emergeProgress) * 455;
    const sway = Math.sin(ct * 3) * 6;
    const dieShake = c.action === 'die' ? Math.sin(t * 52) * 11 : 0;
    const b1 = this.boil(t, 4, 1.3);

    this.drawWithHitFlash(ctx, c.x + sway + dieShake, c.baseY + offsetY, c.hitFlash, (g) => {
      // Lush wild layered frond hair waving like emerald fire!
      g.save();
      g.translate(0, -388);
      const backLeaves = [-128, -82, -38, 0, 40, 84, 128];
      for (let i = 0; i < backLeaves.length; i++) {
        const lx = backLeaves[i];
        const ang = (lx / 128) * 0.72 + Math.sin(ct * 4.5 + i * 0.9) * 0.09;
        const h = i === 3 ? 152 : 118 + (i % 2) * 18;
        g.save();
        g.rotate(ang);
        g.fillStyle = i % 2 === 0 ? '#3f832b' : '#57a83c';
        g.strokeStyle = INK;
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(-25, 20);
        g.quadraticCurveTo(-30, -h * 0.65, 0, -h);
        g.quadraticCurveTo(30, -h * 0.65, 25, 20);
        g.closePath();
        g.fill();
        g.stroke();

        // Crisp central leaf vein
        g.strokeStyle = '#97db65';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, 6);
        g.quadraticCurveTo(2, -h * 0.45, 0, -h * 0.8);
        g.stroke();
        g.restore();
      }
      g.restore();

      // Massive imposing ribbed carrot body with gouache shading!
      const grad = g.createLinearGradient(-118, -240, 118, -240);
      grad.addColorStop(0, '#a83c0e');
      grad.addColorStop(0.28, '#ec6d18');
      grad.addColorStop(0.62, '#fb9b2a');
      grad.addColorStop(0.88, '#e36115');
      grad.addColorStop(1, '#9f370d');
      g.fillStyle = grad;
      g.strokeStyle = INK;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(-78, 24);
      g.bezierCurveTo(-102 + b1, -110, -130, -274, -108, -366);
      g.quadraticCurveTo(0, -424, 108, -366);
      g.bezierCurveTo(130 - b1, -274, 102, -110, 78, 24);
      g.closePath();
      g.fill();
      g.stroke();

      // Vertical gouache highlight stripe
      g.fillStyle = 'rgba(255, 224, 148, 0.28)';
      g.beginPath();
      g.ellipse(-26, -195, 26, 155, -0.05, 0, Math.PI * 2);
      g.fill();

      // Deep horizontal carrot ridges & subtle ink hatch marks
      g.strokeStyle = 'rgba(122, 38, 8, 0.52)';
      g.lineWidth = 4.2;
      [
        [-68, -78, 56],
        [-78, -148, 66],
        [-88, -228, 72],
        [-82, -310, 48],
        [36, -112, 52],
        [46, -196, 58],
        [38, -288, 46],
      ].forEach(([x, y, len]) => {
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + len * 0.5, y - 8, x + len, y + 3);
        g.stroke();
      });

      // Signature glowing vertical almond third eye on forehead!
      const eyeOpen = c.thirdEyeOpen;
      const eyeY = -318;
      if (eyeOpen > 0.04) {
        const aura = g.createRadialGradient(0, eyeY, 6, 0, eyeY, 72 * eyeOpen);
        aura.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        aura.addColorStop(0.38, 'rgba(255, 80, 220, 0.72)');
        aura.addColorStop(1, 'rgba(255, 80, 220, 0)');
        g.fillStyle = aura;
        g.beginPath();
        g.arc(0, eyeY, 72 * eyeOpen, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = '#ffffff';
        g.strokeStyle = INK;
        g.lineWidth = 5.5;
        g.beginPath();
        g.moveTo(0, eyeY - 40 * eyeOpen);
        g.quadraticCurveTo(38 * eyeOpen, eyeY, 0, eyeY + 40 * eyeOpen);
        g.quadraticCurveTo(-38 * eyeOpen, eyeY, 0, eyeY - 40 * eyeOpen);
        g.closePath();
        g.fill();
        g.stroke();

        g.fillStyle = '#d92eb6';
        g.beginPath();
        g.arc(0, eyeY, 16 * eyeOpen, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff58f';
        g.beginPath();
        g.arc(0, eyeY, 7 * eyeOpen, 0, Math.PI * 2);
        g.fill();
      } else {
        g.strokeStyle = '#8b2f09';
        g.lineWidth = 4.5;
        g.beginPath();
        g.moveTo(0, -346);
        g.lineTo(0, -292);
        g.stroke();
      }

      // Unmistakable Cuphead hypnotic spiral eyes!
      [-46, 46].forEach((ex, idx) => {
        const ey = -238;
        g.fillStyle = c.action === 'beam_fire' || c.action === 'beam_charge' ? '#fff0fd' : '#ffef78';
        g.strokeStyle = INK;
        g.lineWidth = 5.5;
        g.beginPath();
        g.ellipse(ex, ey, 31, 36, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();

        if (c.action === 'die') {
          g.strokeStyle = INK;
          g.lineWidth = 5;
          g.beginPath();
          g.moveTo(ex - 13, ey - 13); g.lineTo(ex + 13, ey + 13);
          g.moveTo(ex + 13, ey - 13); g.lineTo(ex - 13, ey + 13);
          g.stroke();
        } else {
          g.save();
          g.beginPath();
          g.ellipse(ex, ey, 26, 31, 0, 0, Math.PI * 2);
          g.clip();
          g.translate(ex + Math.cos(c.eyeAngle) * 5, ey + Math.sin(c.eyeAngle) * 5);
          g.rotate(t * (idx === 0 ? 7 : -7));
          // True rotating Archimedean spiral!
          g.strokeStyle = INK;
          g.lineWidth = 3.8;
          g.beginPath();
          for (let a = 0; a < Math.PI * 5; a += 0.28) {
            const sr = a * 1.65;
            const px = Math.cos(a) * sr;
            const py = Math.sin(a) * sr;
            if (a === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.stroke();
          g.restore();
        }
      });

      // Wicked grinning mouth with individual shaded teeth
      g.fillStyle = '#400b15';
      g.strokeStyle = INK;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(-72, -162);
      g.quadraticCurveTo(0, -146, 72, -162);
      g.quadraticCurveTo(54, -90, 0, -90);
      g.quadraticCurveTo(-54, -90, -72, -162);
      g.closePath();
      g.fill();
      g.stroke();

      g.fillStyle = '#e54e68';
      g.beginPath();
      g.ellipse(0, -104, 30, 12, 0, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = '#fff5d6';
      g.strokeStyle = INK;
      g.lineWidth = 3.2;
      g.fillRect(-50, -158, 100, 18);
      g.strokeRect(-50, -158, 100, 18);
      for (let tx = -25; tx <= 25; tx += 25) {
        g.beginPath();
        g.moveTo(tx, -158);
        g.lineTo(tx, -140);
        g.stroke();
      }

      // Expressive floating white-gloved psychic hands!
      const handsToTemples = c.action === 'beam_charge' || c.action === 'beam_fire';
      [-1, 1].forEach((dir) => {
        const hx = handsToTemples ? dir * 118 : dir * 168;
        const hy = handsToTemples
          ? -304 + Math.sin(t * 28) * 4
          : -214 + Math.sin(c.handPhase + dir) * 34;
        g.save();
        g.translate(hx, hy);
        g.rotate(handsToTemples ? dir * -0.45 : dir * Math.sin(c.handPhase) * 0.28);
        // White cuff
        g.fillStyle = '#faf2dd';
        g.strokeStyle = INK;
        g.lineWidth = 5;
        g.beginPath();
        g.ellipse(0, 26, 22, 12, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        // Palm & fingers
        g.beginPath();
        g.ellipse(0, 0, 30, 34, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        // Thumb
        g.beginPath();
        g.ellipse(dir * -24, 2, 11, 16, dir * -0.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        // Finger crease lines
        g.lineWidth = 3.2;
        g.beginPath();
        g.moveTo(-10, -28); g.lineTo(-10, -6);
        g.moveTo(4, -30); g.lineTo(4, -8);
        g.moveTo(16, -24); g.lineTo(14, -4);
        g.stroke();
        g.restore();
      });
    });

    // Crisp concentric psychic warning rings + crackles during beam charge!
    if (c.action === 'beam_charge' && c.thirdEyeOpen > 0.15) {
      const eyeX = c.x + sway;
      const eyeY = c.baseY + offsetY - 318;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 110, 224, 0.85)';
      ctx.lineWidth = 4;
      for (let k = 0; k < 2; k++) {
        const r = 34 + ((t * 175 + k * 52) % 104);
        ctx.globalAlpha = Math.max(0, 1 - r / 138);
        ctx.beginPath();
        ctx.arc(eyeX, eyeY, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ==================== SECRET: HORACE RADISH ====================
  private drawRadish(ctx: CanvasRenderingContext2D, r: RadishState, t: number) {
    ctx.save();
    ctx.translate(r.x, r.y);

    // Spinning cartoon tornado dust funnel at base!
    if (r.action === 'spin') {
      ctx.save();
      ctx.fillStyle = 'rgba(218, 198, 162, 0.72)';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const y = -8 - i * 16;
        const w = 22 + i * 14 + Math.sin(t * 28 + i) * 6;
        ctx.beginPath();
        ctx.ellipse(0, y, w, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    const spinSquash = r.action === 'spin' ? 0.92 + Math.sin(t * 42) * 0.12 : 1;
    ctx.scale(r.facing * spinSquash, 1 / spinSquash);

    // Spiky leafy hair crown
    ctx.fillStyle = '#4f9c35';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-20, -60);
    ctx.lineTo(-28, -98);
    ctx.lineTo(-6, -76);
    ctx.lineTo(4, -108);
    ctx.lineTo(18, -74);
    ctx.lineTo(32, -94);
    ctx.lineTo(18, -60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Two-tone purple-to-cream radish bulb
    const rGrad = ctx.createLinearGradient(0, -68, 0, 0);
    rGrad.addColorStop(0, r.hitFlash > 0.1 ? '#fff7dc' : '#cf2e69');
    rGrad.addColorStop(0.68, r.hitFlash > 0.1 ? '#fff7dc' : '#e04f87');
    rGrad.addColorStop(1, '#fff3db');
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.ellipse(0, -34, 34, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fierce angry eyes & snarling grin
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(10, -40, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(13, -39, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-4, -56);
    ctx.lineTo(24, -46);
    ctx.stroke();

    ctx.fillStyle = '#400f1b';
    ctx.beginPath();
    ctx.arc(10, -22, 11, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // ==================== CUPHEAD PLAYER ====================
  private drawPlayerShadow(ctx: CanvasRenderingContext2D, p: PlayerState) {
    const height = Math.max(0, GROUND_Y - p.y);
    const scale = Math.max(0.32, 1 - height / 340);
    ctx.save();
    ctx.fillStyle = 'rgba(20, 12, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(p.x, GROUND_Y + 4, 30 * scale, 8.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPlayerGhost(ctx: CanvasRenderingContext2D, p: PlayerState, deathTimer: number, t: number) {
    const elapsed = Math.max(0, 1.45 - deathTimer);
    const rise = elapsed * 145;
    const sway = Math.sin(t * 9) * 14;
    const alpha = Math.max(0.3, Math.min(0.92, deathTimer * 1.1));

    ctx.save();
    ctx.translate(p.x + sway, p.y - 54 - rise);
    ctx.globalAlpha = alpha;

    // Golden spinning halo above ghost Cuphead!
    ctx.strokeStyle = '#ffe56b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, -52, 22, 7, Math.sin(t * 6) * 0.12, 0, Math.PI * 2);
    ctx.stroke();

    // Little fluttering angel wings
    const flap = Math.sin(t * 18) * 0.35;
    [-1, 1].forEach((dir) => {
      ctx.save();
      ctx.translate(dir * 22, -4);
      ctx.rotate(dir * flap);
      ctx.fillStyle = '#e6fbff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(dir * 16, 0, 18, 9, dir * -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    // Translucent cyan-white ghost cup silhouette
    ctx.fillStyle = '#dbf9ff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-24, -18);
    ctx.quadraticCurveTo(0, -28, 24, -18);
    ctx.bezierCurveTo(28, 12, 20, 34, 6, 48);
    ctx.quadraticCurveTo(0, 38, -8, 52);
    ctx.bezierCurveTo(-22, 34, -28, 12, -24, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shocked X/hollow eyes
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(-8, -2, 5, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(9, -2, 5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 14, 6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerState, t: number) {
    // Classic hurt invulnerability blink
    if (p.invulnTimer > 0 && Math.floor(t * 24) % 2 === 0 && p.superBeamTimer <= 0) return;

    // Smoke Bomb dash silhouette puff!
    if (p.dashTimer > 0.03) {
      ctx.save();
      ctx.translate(p.x, p.y - 40);
      ctx.fillStyle = 'rgba(248, 240, 222, 0.85)';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const a = t * 20 + i * 1.57;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 14, Math.sin(a) * 14, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    // Parry pink flash ring!
    if (p.parryFlash > 0) {
      ctx.save();
      ctx.strokeStyle = '#ff57cb';
      ctx.lineWidth = 6.5;
      ctx.globalAlpha = p.parryFlash / 0.22;
      ctx.beginPath();
      ctx.arc(0, -p.h * 0.5, 50 + (1 - p.parryFlash / 0.22) * 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.scale(p.facing * p.squashX, p.squashY);

    const running = p.grounded && Math.abs(p.vx) > 40 && !p.ducking;
    const runCycle = running ? Math.sin(t * 21) : 0;
    const bob = p.grounded && !running && !p.ducking ? Math.sin(t * 7.5) * 2.8 : 0;
    const isBlinking = Math.sin(t * 2.6) > 0.965 && p.hurtTimer <= 0;
    const isShooting = p.muzzleFlashTimer > 0;

    // Articulated rubber-hose legs & chunky lace-up boots!
    const legH = p.ducking ? 12 : 24;
    [-1, 1].forEach((side) => {
      const lx = side * 9 + runCycle * side * 14;
      const lift = running && side * runCycle > 0 ? 10 : !p.grounded ? 6 : 0;
      const kneeX = (side * 6 + lx) * 0.5 + side * 4;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(side * 6, -legH - 4 + bob);
      ctx.quadraticCurveTo(kneeX, -legH * 0.5 - lift * 0.5, lx, -7 - lift);
      ctx.stroke();

      // Chunky brown cartoon boot with toe shine
      ctx.fillStyle = '#734420';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(lx + 7, -6 - lift, 14, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 222, 182, 0.38)';
      ctx.beginPath();
      ctx.ellipse(lx + 11, -9 - lift, 5, 2.8, -0.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Iconic red cartoon shorts with two white oval buttons + black torso!
    const torsoY = p.ducking ? -28 : -44 + bob;
    ctx.fillStyle = '#dc2d22';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.ellipse(0, torsoY + 14, 18, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Black waist / shirt torso
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(0, torsoY + 1, 13.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny cream collar highlight
    ctx.fillStyle = '#fff5dc';
    ctx.beginPath();
    ctx.ellipse(4, torsoY + 10, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cuphead head!
    const headY = p.ducking ? -46 : -68 + bob;
    ctx.save();
    ctx.translate(0, headY);
    if (!p.grounded && p.parryWindow > 0) ctx.rotate(t * 17); // Iconic parry somersault spin!
    else if (p.hurtTimer > 0) ctx.rotate(-0.22);

    // Handle on back of cup
    ctx.strokeStyle = INK;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(-21, 2, 11.5, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#fbf4e4';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Bendy red-and-white striped straw (whips gently with motion!)
    const strawWhip = Math.max(-8, Math.min(8, -p.vx * 0.015)) + Math.sin(t * 10) * 1.5;
    ctx.save();
    ctx.translate(-5, -18);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 13.5;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-4 + strawWhip * 0.3, -15);
    ctx.lineTo(-19 + strawWhip, -23);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7.5;
    ctx.stroke();
    ctx.strokeStyle = '#e0352c';
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Porcelain cup silhouette with warm shadow shading
    const cupGrad = ctx.createLinearGradient(-22, -16, 22, 22);
    cupGrad.addColorStop(0, '#fffaf0');
    cupGrad.addColorStop(0.7, '#f8eed8');
    cupGrad.addColorStop(1, '#e1cfb0');
    ctx.fillStyle = cupGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-23, -16);
    ctx.quadraticCurveTo(0, -25, 25, -15);
    ctx.bezierCurveTo(26, 17, 17, 27, 0, 27);
    ctx.bezierCurveTo(-19, 27, -25, 16, -23, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Milk rim inside cup
    ctx.fillStyle = '#d4e8f0';
    ctx.beginPath();
    ctx.ellipse(1, -15, 20, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Iconic pie-cut eyes (animated blink + determined shooting squint!)
    if (isBlinking) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(2, -1); ctx.lineTo(12, -1);
      ctx.moveTo(15, -1); ctx.lineTo(22, -1);
      ctx.stroke();
    } else {
      ctx.fillStyle = INK;
      const eyeH = isShooting ? 8.2 : 10;
      ctx.beginPath();
      ctx.ellipse(7, -1, 5.8, eyeH, 0, 0, Math.PI * 2);
      ctx.ellipse(18, -1, 4.8, eyeH * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.moveTo(7, -1); ctx.lineTo(13, -5); ctx.lineTo(13, 3); ctx.closePath();
      ctx.fill();
      if (isShooting) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(2, -10); ctx.lineTo(13, -7);
        ctx.stroke();
      }
    }

    // Iconic tiny glossy red button nose
    ctx.fillStyle = '#e03226';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(14, 7.5, 6.8, 5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(12, 6, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Determined grin (or shocked O mouth when hurt!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    if (p.hurtTimer > 0) {
      ctx.fillStyle = '#601820';
      ctx.beginPath();
      ctx.ellipse(9, 15, 5, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(8, 12, 8.5, 0.08, Math.PI * 0.78);
      ctx.stroke();
    }

    ctx.restore();

    // Finger-gun gloved arm aiming accurately in 8 directions!
    const aimAngle = Math.atan2(p.aimY, p.aimX * p.facing);
    const recoil = p.muzzleFlashTimer > 0 ? -4 : 0;
    ctx.save();
    ctx.translate(4, torsoY + 2);
    ctx.rotate(aimAngle);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(10, 4, 21 + recoil, 0);
    ctx.stroke();

    // White cuffed cartoon glove
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(25 + recoil, 0, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(31 + recoil, -2);
    ctx.lineTo(41 + recoil, -2);
    ctx.stroke();

    // Sharp starburst muzzle flash!
    if (p.muzzleFlashTimer > 0) {
      this.drawComicStar(
        ctx,
        46,
        -1,
        17,
        p.weapon === 'spread' ? '#ff9966' : '#a8f2ff',
        '#ffffff',
        t * 25
      );
    }
    ctx.restore();

    ctx.restore();
  }

  private drawSuperBeam(ctx: CanvasRenderingContext2D, p: PlayerState, t: number) {
    const startX = p.x + p.facing * 26;
    const beamY = p.y - 50;
    const endX = p.facing === 1 ? VIRTUAL_W + 40 : -40;
    const h = 114 + Math.sin(t * 50) * 16;

    ctx.save();
    ctx.fillStyle = 'rgba(40, 178, 255, 0.42)';
    ctx.fillRect(Math.min(startX, endX), beamY - h * 0.78, Math.abs(endX - startX), h * 1.56);

    ctx.fillStyle = '#85e6ff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.fillRect(Math.min(startX, endX), beamY - h * 0.5, Math.abs(endX - startX), h);
    ctx.strokeRect(Math.min(startX, endX), beamY - h * 0.5, Math.abs(endX - startX), h);

    ctx.fillStyle = '#fffce6';
    ctx.fillRect(Math.min(startX, endX), beamY - h * 0.24, Math.abs(endX - startX), h * 0.48);

    // Roaring muzzle orb
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3dc8ff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(startX + p.facing * 12, beamY, h * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ==================== BULLETS & PROJECTILES ====================
  private drawPlayerBullet(ctx: CanvasRenderingContext2D, b: PlayerBullet, t: number) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    if (b.kind === 'pea') {
      // Classic glowing turquoise Cuphead Peashooter stream bolt!
      ctx.fillStyle = 'rgba(56, 208, 255, 0.35)';
      ctx.beginPath();
      ctx.ellipse(-6, 0, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4ad4ff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(6, -1.5, 11, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.kind === 'spread') {
      // Crisp crimson-orange dart triangle
      ctx.fillStyle = '#e83328';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-12, -9.5);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-12, 9.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff08a';
      ctx.beginPath();
      ctx.arc(5, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.kind === 'ex_blast') {
      ctx.rotate(t * 15);
      ctx.fillStyle = 'rgba(61, 200, 255, 0.38)';
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38c7ff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffbe0';
      ctx.beginPath();
      ctx.arc(6, 0, 18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ff6b2b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(-15, -13);
      ctx.lineTo(-15, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEnemyProjectile(ctx: CanvasRenderingContext2D, pr: EnemyProjectile, t: number) {
    ctx.save();
    ctx.translate(pr.x, pr.y);

    if (pr.kind === 'dirt_ball') {
      // Motion trail arc behind tumbling dirt clod
      ctx.strokeStyle = 'rgba(232, 202, 152, 0.45)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(16, -6); ctx.lineTo(44, -6);
      ctx.moveTo(20, 6); ctx.lineTo(50, 6);
      ctx.stroke();

      ctx.rotate(pr.angle);
      const grad = ctx.createRadialGradient(-8, -8, 4, 0, 0, pr.radius + 4);
      grad.addColorStop(0, '#a36b38');
      grad.addColorStop(1, '#5a3519');
      ctx.fillStyle = grad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        const r = i % 2 === 0 ? pr.radius + 4 : pr.radius - 3;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3f2410';
      ctx.beginPath();
      ctx.arc(-7, -5, 6.5, 0, Math.PI * 2);
      ctx.arc(9, 7, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'pink_worm') {
      // Unmistakable PARRYABLE smiling wiggling pink worm!
      const glow = 0.28 + Math.sin(t * 16) * 0.14;
      ctx.fillStyle = `rgba(255, 78, 200, ${glow})`;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();

      for (let s = 4; s >= 0; s--) {
        const wx = s * 12 - 14;
        const wy = Math.sin(t * 19 + s * 1.35) * 7;
        ctx.fillStyle = s === 0 ? '#ff89d8' : s % 2 === 0 ? '#f44ec0' : '#ff6ed1';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(wx, wy, 15.5 - s * 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      const hy = Math.sin(t * 19) * 7;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(-18, hy - 5, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-19, hy - 5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // Goofy happy worm grin
      ctx.beginPath();
      ctx.arc(-16, hy + 4, 5, 0, Math.PI);
      ctx.stroke();
      this.drawComicStar(ctx, 26, -24, 9, '#fff5ff', '#ff4ec3', t * 6);
    } else if (pr.kind === 'tear' || pr.kind === 'pink_tear') {
      const pink = pr.kind === 'pink_tear';
      if (pink) {
        ctx.fillStyle = `rgba(255, 78, 200, ${0.26 + Math.sin(t * 14) * 0.12})`;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius + 17, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = pink ? '#ff5fd2' : '#4cc3f7';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, -pr.radius * 1.42);
      ctx.bezierCurveTo(pr.radius * 1.28, -2, pr.radius * 1.12, pr.radius, 0, pr.radius);
      ctx.bezierCurveTo(-pr.radius * 1.12, pr.radius, -pr.radius * 1.28, -2, 0, -pr.radius * 1.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.ellipse(-5.5, 2, 4.5, 8, -0.25, 0, Math.PI * 2);
      ctx.fill();
      if (pink) {
        this.drawComicStar(ctx, 16, -16, 8, '#ffffff', '#ff4ec3', t * 7);
      }
    } else if (pr.kind === 'homing_carrot') {
      ctx.rotate(pr.angle);
      // Speed streaks behind homing missile carrot
      ctx.strokeStyle = 'rgba(255, 232, 168, 0.52)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-36, -10); ctx.lineTo(-58, -10);
      ctx.moveTo(-36, 10); ctx.lineTo(-58, 10);
      ctx.stroke();

      // Leafy green tailfins
      ctx.fillStyle = '#4da134';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-46, -18);
      ctx.lineTo(-34, 0);
      ctx.lineTo(-46, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Textured orange carrot cone body
      const cGrad = ctx.createLinearGradient(0, -18, 0, 18);
      cGrad.addColorStop(0, pr.hitFlash > 0.1 ? '#fff7dc' : '#ffa236');
      cGrad.addColorStop(1, pr.hitFlash > 0.1 ? '#fff7dc' : '#d65912');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.moveTo(33, 0);
      ctx.quadraticCurveTo(6, -20, -24, -15);
      ctx.quadraticCurveTo(-30, 0, -24, 15);
      ctx.quadraticCurveTo(6, 20, 33, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Furious tiny carrot face
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.arc(5, -3.5, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(7, -3.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-1, -12); ctx.lineTo(11, -7);
      ctx.stroke();
    } else if (pr.kind === 'psychic_beam') {
      // Vibrant expanding concentric psychedelic ring wave!
      const colors = ['#fff9a8', '#ff57dc', '#9b4dff'];
      const r = pr.radius + Math.sin(t * 24 + pr.beamPhase) * 3.5;
      ctx.rotate(pr.angle);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 11.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.56, r * 1.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = colors[pr.beamPhase % colors.length];
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawComicStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    fill: string,
    outline: string,
    rot: number
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = fill;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i;
      ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
      ctx.lineTo(
        Math.cos(a + Math.PI / 4) * size * 0.34,
        Math.sin(a + Math.PI / 4) * size * 0.34
      );
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, engine: BotanicPanicEngine) {
    ctx.save();
    for (const pt of engine.particles) {
      const k = pt.life / pt.maxLife;
      const size = pt.size + (pt.sizeEnd - pt.size) * k;
      ctx.globalAlpha = Math.max(0, 1 - k);

      if (pt.kind === 'ring') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.5, 9.5 * (1 - k));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'star') {
        this.drawComicStar(ctx, pt.x, pt.y, Math.max(2, size), pt.color, INK, pt.rotation);
      } else if (pt.kind === 'spark') {
        this.drawComicStar(ctx, pt.x, pt.y, Math.max(2, size * 1.15), pt.color, '#ffffff', pt.rotation);
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.5, size), 0, Math.PI * 2);
        ctx.fill();
        if (pt.outline) {
          ctx.strokeStyle = pt.outline;
          ctx.lineWidth = 2.8;
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  private drawFilmEffects(ctx: CanvasRenderingContext2D, engine: BotanicPanicEngine) {
    // Warm vintage radial vignette
    const vig = ctx.createRadialGradient(
      VIRTUAL_W * 0.5,
      VIRTUAL_H * 0.5,
      VIRTUAL_W * 0.31,
      VIRTUAL_W * 0.5,
      VIRTUAL_H * 0.5,
      VIRTUAL_W * 0.67
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(22,12,6,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    if (!engine.settings.filmGrain) return;

    // Subtle warm projector brightness flicker
    const flicker = Math.sin(engine.worldTime * 37) * 0.012;
    if (flicker > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 244, 214, ${flicker.toFixed(4)})`;
      ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
      ctx.restore();
    }

    // Animated grain tile
    ctx.save();
    ctx.globalAlpha = 0.24;
    const ox = (Math.random() * 256) | 0;
    const oy = (Math.random() * 256) | 0;
    const pattern = ctx.createPattern(this.grainCanvas, 'repeat');
    if (pattern) {
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pattern;
      ctx.fillRect(ox, oy, VIRTUAL_W, VIRTUAL_H);
    }
    ctx.restore();

    // Occasional thin 1930s vertical film scratch
    if (Math.random() < 0.16) {
      const sx = Math.random() * VIRTUAL_W;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 246, 224, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + (Math.random() - 0.5) * 4, VIRTUAL_H);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawIris(ctx: CanvasRenderingContext2D, progress: number) {
    const r = Math.max(0, progress * Math.hypot(VIRTUAL_W * 0.5, VIRTUAL_H * 0.5) * 1.08);
    ctx.save();
    ctx.fillStyle = '#120d0a';
    ctx.beginPath();
    ctx.rect(0, 0, VIRTUAL_W, VIRTUAL_H);
    ctx.arc(VIRTUAL_W * 0.5, VIRTUAL_H * 0.5, r, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    ctx.restore();
  }
}
