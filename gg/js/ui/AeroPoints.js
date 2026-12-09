/**
 * AeroPoints.js - AeroSync Pilot Progression & Aero Points (AP) System
 * Tracks 50 Pilot Ranks (200 AP per rank) with distance flight, photos,
 * aerobatic stunts, racing gates, and precision flight missions.
 */
class AeroPoints {
  constructor() {
    this.total = 0;
    this.sessionPoints = 0;
    this.distAccumulator = 0;

    this.ranks = [
      'Beginner', 'Novice', 'Trainee', 'Recruit', 'Initiate',
      'Scout', 'Pathfinder', 'Tracker', 'Ranger', 'Operator',
      'Specialist', 'Technician', 'Engineer', 'Aviator', 'Navigator',
      'Blazer', 'Pioneer', 'Vanguard', 'Sentinel', 'Guardian',
      'Defender', 'Champion', 'Hero', 'Elite', 'Veteran',
      'Master', 'Grandmaster', 'Supreme', 'Ace', 'Titan',
      'Legend', 'Mythic', 'Phantom', 'Spectre', 'Shadow',
      'Nova', 'Phoenix', 'Dragon', 'Demon', 'Overlord',
      'Conqueror', 'Sovereign', 'Emperor', 'Divine', 'Celestial',
      'Immortal', 'Ascendant', 'Transcendent', 'Inferno', 'Aero God'
    ];

    this.load();
  }

  load() {
    try {
      const saved = localStorage.getItem('aerosync_ap');
      if (saved) {
        this.total = parseInt(saved, 10) || 0;
      }
    } catch (_) {}
  }

  save() {
    try {
      localStorage.setItem('aerosync_ap', this.total.toString());
    } catch (_) {}
  }

  getRank() {
    const rankIndex = Math.min(this.ranks.length - 1, Math.floor(this.total / 200));
    const currentRankName = this.ranks[rankIndex];
    const pointsInLevel = this.total % 200;
    const progressPct = Math.min(100, Math.round((pointsInLevel / 200) * 100));

    return {
      index: rankIndex + 1,
      totalRanks: this.ranks.length,
      name: currentRankName,
      shortLabel: `R${rankIndex + 1} ${currentRankName}`,
      pointsInLevel,
      pointsNeeded: 200,
      progressPct
    };
  }

  award(points, reason = '') {
    if (!points || points <= 0) return;
    const prevRank = this.getRank().index;
    this.total += points;
    this.sessionPoints += points;
    this.save();

    const newRank = this.getRank().index;
    if (newRank > prevRank) {
      this.showRankUpBanner(this.getRank().name);
    }
    this.showFloatPoints(points, reason);
  }

  awardDistance(meters) {
    if (meters <= 0) return;
    this.distAccumulator += meters;
    if (this.distAccumulator >= 80) {
      const pts = Math.floor(this.distAccumulator / 80);
      this.distAccumulator %= 80;
      this.total += pts;
      this.sessionPoints += pts;
      this.save();
    }
  }

  awardPhoto() {
    this.award(25, '📷 AERIAL PHOTO');
  }

  awardStunt(stuntName = 'STUNT') {
    this.award(50, `🔥 ${stuntName.toUpperCase()}`);
  }

  awardGatePass(gateName = 'GATE') {
    this.award(30, `🎯 ${gateName.toUpperCase()}`);
  }

  awardMission(missionTitle = 'MISSION') {
    this.award(300, `🏆 ${missionTitle.toUpperCase()} COMPLETE`);
  }

  showFloatPoints(points, reason) {
    const container = document.getElementById('ai-vision-layer') || document.body;
    const el = document.createElement('div');
    el.style.cssText = `
      position: fixed;
      left: 50%;
      top: 140px;
      transform: translate(-50%, 0);
      background: rgba(10, 24, 40, 0.9);
      border: 1.5px solid #ffd700;
      color: #ffd700;
      padding: 6px 14px;
      border-radius: 20px;
      font-family: 'Orbitron', sans-serif;
      font-size: 12px;
      font-weight: 800;
      pointer-events: none;
      z-index: 220;
      box-shadow: 0 0 15px rgba(255, 215, 0, 0.5);
      animation: apFloatUp 1.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    `;
    el.innerText = `+${points} AP ${reason}`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }

  showRankUpBanner(rankName) {
    const banner = document.getElementById('stunt-banner');
    if (banner) {
      banner.innerText = `🎖️ RANK PROMOTION: ${rankName.toUpperCase()}!`;
      banner.classList.add('show');
      setTimeout(() => banner.classList.remove('show'), 3500);
    }
  }

  update(dt) {
    // Continuous idle state / animation tick if needed
  }
}

// Float animation keyframes if not defined
if (typeof document !== 'undefined' && !document.getElementById('ap-keyframes')) {
  const style = document.createElement('style');
  style.id = 'ap-keyframes';
  style.textContent = `
    @keyframes apFloatUp {
      0% { opacity: 0; transform: translate(-50%, 20px) scale(0.8); }
      20% { opacity: 1; transform: translate(-50%, 0) scale(1.05); }
      80% { opacity: 1; transform: translate(-50%, -15px) scale(1); }
      100% { opacity: 0; transform: translate(-50%, -40px) scale(0.9); }
    }
  `;
  document.head.appendChild(style);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AeroPoints;
} else if (typeof window !== 'undefined') {
  window.AeroPoints = AeroPoints;
}
