import { CHARACTER_MOODS } from '../shared/overlay-bounds.mjs';
import { AVATAR_OPTIONS, mergeAvatarAppearance } from '../shared/avatar-catalog.mjs';
export { CHARACTER_MOODS };

let uidCounter = 0;

function findOption(group, id) {
  const list = AVATAR_OPTIONS[group] || [];
  return list.find((item) => item.id === id) || list[0];
}

/**
 * Modular, procedural SVG Study Buddy renderer.
 * Builds distinct characters & custom Bitmoji-style avatars from vector layers
 * while keeping lip-sync, blinking, gaze tracking, scaling, and mood animations intact.
 */
export class CharacterSVG {
  constructor(container, appearance = null) {
    this.container = container;
    this.uid = ++uidCounter;
    this.mood = 'idle';
    this.feeling = 'calm';
    this.speaking = false;
    this.mouthLevel = 0;
    this.mouthShape = 'closed';
    this.hasLiveAudioSync = false;
    this.accentColor = '#f472b6';
    this.scale = 1.0;
    this.appearance = mergeAvatarAppearance('casual', appearance);
    this.speakInterval = null;
    this.mouthOpenPhase = false;
    this.blinkTimeout = null;
    this.burstTimeout = null;
    this.destroyed = false;
    this.render();
    this.startBlinking();
  }

  setAppearance(appearance) {
    this.appearance = mergeAvatarAppearance('casual', appearance);
    this.render();
    this.setScale(this.scale);
    this.setMood(this.mood);
    this.setFeeling(this.feeling);
  }

  setAccent(color) {
    this.accentColor = color || '#f472b6';
    if (this.svg) {
      this.svg.style.setProperty('--buddy-accent', this.accentColor);
    }
  }

  setScale(scale) {
    const s = Math.max(0.65, Math.min(1.5, Number(scale) || 1.0));
    this.scale = s;
    if (this.svg) {
      this.svg.setAttribute('width', String(Math.round(210 * s)));
      this.svg.setAttribute('height', String(Math.round(220 * s)));
    }
  }

  destroy() {
    this.destroyed = true;
    if (this.blinkTimeout) {
      clearTimeout(this.blinkTimeout);
      this.blinkTimeout = null;
    }
    if (this.speakInterval) {
      clearInterval(this.speakInterval);
      this.speakInterval = null;
    }
    if (this.burstTimeout) {
      clearTimeout(this.burstTimeout);
      this.burstTimeout = null;
    }
  }

  renderOutfit(a, pal) {
    const g = `outfitGrad-${this.uid}`;
    const c = a.clothing;
    let detail = '';

    if (c === 'tactical') {
      detail = `
        <rect x="66" y="152" width="88" height="58" rx="8" fill="${pal.secondary}" opacity="0.55"/>
        <rect x="74" y="164" width="24" height="18" rx="3" fill="${pal.primary}" stroke="${pal.trim}" stroke-width="1.5"/>
        <rect x="122" y="164" width="24" height="18" rx="3" fill="${pal.primary}" stroke="${pal.trim}" stroke-width="1.5"/>
        <path d="M98 145 L110 156 L122 145" fill="none" stroke="${pal.trim}" stroke-width="3"/>
      `;
    } else if (c === 'wizard_robe') {
      detail = `
        <path d="M84 143 L110 185 L136 143" fill="none" stroke="${pal.trim}" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="110" cy="186" r="6" fill="#fde047"/>
        <path d="M68 188 L152 188" stroke="${pal.trim}" stroke-width="2" stroke-dasharray="4 4"/>
      `;
    } else if (c === 'police_uniform') {
      detail = `
        <path d="M94 143 L110 176 L126 143" fill="#e2e8f0"/>
        <polygon points="107,148 113,148 112,180 108,180" fill="#0f172a"/>
        <polygon points="136,162 143,166 141,175 131,175 129,166" fill="#facc15" stroke="#ca8a04" stroke-width="1.5"/>
      `;
    } else if (c === 'spacesuit') {
      detail = `
        <ellipse cx="110" cy="147" rx="36" ry="9" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
        <rect x="90" y="164" width="40" height="24" rx="5" fill="#e2e8f0" stroke="${pal.trim}" stroke-width="2"/>
        <circle cx="100" cy="176" r="4" fill="#ef4444"/>
        <circle cx="112" cy="176" r="4" fill="#22c55e"/>
        <rect x="120" y="172" width="6" height="8" rx="1" fill="#38bdf8"/>
      `;
    } else if (c === 'robot_chassis' || c === 'cyber_suit') {
      detail = `
        <path d="M72 156 L92 172 L128 172 L148 156" fill="none" stroke="${pal.trim}" stroke-width="3"/>
        <circle cx="110" cy="178" r="10" fill="#0f172a" stroke="${pal.trim}" stroke-width="2.5"/>
        <circle cx="110" cy="178" r="5" fill="${pal.trim}"/>
      `;
    } else if (c === 'academy_blazer') {
      detail = `
        <path d="M90 144 L110 178 L130 144" fill="#f8fafc"/>
        <path d="M101 150 L119 150 L110 162 Z" fill="${pal.trim}"/>
        <circle cx="136" cy="174" r="5" fill="#fde047"/>
      `;
    } else if (c === 'elf_cloak') {
      detail = `
        <path d="M60 152 Q110 174 160 152 L166 208 L54 208 Z" fill="${pal.primary}" opacity="0.88"/>
        <circle cx="110" cy="158" r="6" fill="#fde047" stroke="#065f46" stroke-width="2"/>
      `;
    } else if (c === 'lab_coat') {
      detail = `
        <path d="M96 144 L110 198 L124 144" fill="#38bdf8" opacity="0.25"/>
        <rect x="74" y="178" width="20" height="22" rx="3" fill="none" stroke="#94a3b8" stroke-width="1.8"/>
        <line x1="80" y1="173" x2="80" y2="181" stroke="#ef4444" stroke-width="2.2"/>
        <line x1="86" y1="173" x2="86" y2="181" stroke="#3b82f6" stroke-width="2.2"/>
      `;
    } else if (c === 'shinobi') {
      detail = `
        <path d="M74 145 L146 206 M146 145 L74 206" stroke="#1e293b" stroke-width="7" opacity="0.7"/>
        <path d="M84 146 Q110 160 136 146" fill="none" stroke="${pal.trim}" stroke-width="4"/>
      `;
    } else if (c === 'plaid_shirt') {
      const pat = `plaidPat-${this.uid}`;
      const clip = `torsoClip-${this.uid}`;
      detail = `
        <path d="M56 176 C56 148, 82 142, 110 142 C138 142, 164 148, 164 176 L168 206 C168 211, 162 214, 155 214 L65 214 C58 214, 52 211, 52 206 Z" fill="url(#${pat})" clip-path="url(#${clip})"/>
        <path d="M96 142 Q110 153 124 142 L110 156 Z" fill="#8f6745" opacity="0.45"/>
        <path d="M91 141 L110 156 L95 160 L85 147 Z" fill="${pal.primary}" stroke="${pal.trim}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M129 141 L110 156 L125 160 L135 147 Z" fill="${pal.primary}" stroke="${pal.trim}" stroke-width="1.5" stroke-linejoin="round"/>
        <circle cx="95.5" cy="155.5" r="1.35" fill="#231d19"/>
        <circle cx="124.5" cy="155.5" r="1.35" fill="#231d19"/>
        <rect x="106.5" y="155" width="7" height="58" rx="1.4" fill="${pal.primary}" stroke="${pal.trim}" stroke-width="1.15"/>
        <circle cx="110" cy="164" r="2.1" fill="#231d19"/>
        <circle cx="110" cy="178" r="2.1" fill="#231d19"/>
        <circle cx="110" cy="192" r="2.1" fill="#231d19"/>
        <circle cx="110" cy="206" r="2.1" fill="#231d19"/>
        <circle cx="109.4" cy="163.4" r="0.6" fill="#6b5c50"/>
        <circle cx="109.4" cy="177.4" r="0.6" fill="#6b5c50"/>
        <circle cx="109.4" cy="191.4" r="0.6" fill="#6b5c50"/>
        <circle cx="109.4" cy="205.4" r="0.6" fill="#6b5c50"/>
      `;
    } else if (c === 'white_thobe') {
      detail = `
        <path d="M58 176 C60 150, 84 144, 110 144 C136 144, 160 150, 162 176 L166 206 C166 211, 160 214, 154 214 L66 214 C60 214, 54 211, 54 206 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.8"/>
        <path d="M92 142 Q110 151 128 142 L126 154 Q110 162 94 154 Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.6" stroke-linejoin="round"/>
        <rect x="106" y="155" width="8" height="44" rx="2.5" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1.2"/>
        <circle cx="110" cy="164" r="1.7" fill="#94a3b8"/>
        <circle cx="110" cy="176" r="1.7" fill="#94a3b8"/>
        <circle cx="110" cy="188" r="1.7" fill="#94a3b8"/>
        <path d="M78 164 Q83 186 81 210 M142 164 Q137 186 139 210" fill="none" stroke="#e2e8f0" stroke-width="1.6" stroke-linecap="round"/>
      `;
    } else if (c === 'pirate_coat') {
      detail = `
        <path d="M94 144 L110 184 L126 144" fill="#fef3c7"/>
        <path d="M74 150 L146 204" stroke="#facc15" stroke-width="6"/>
        <circle cx="134" cy="164" r="4" fill="#fde047"/>
      `;
    } else {
      // Cozy hoodie default
      detail = `
        <path d="M84 144 Q110 162 136 144" fill="none" stroke="var(--buddy-accent)" stroke-width="4" stroke-linecap="round"/>
        <line x1="98" y1="154" x2="98" y2="178" stroke="#e0e7ff" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="122" y1="154" x2="122" y2="178" stroke="#e0e7ff" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="136" cy="182" r="7" fill="var(--buddy-accent)" opacity="0.9"/>
        <path d="M133 182 L135.5 184.5 L140 179.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    }

    return `
      <path d="M56 176 C56 148, 82 142, 110 142 C138 142, 164 148, 164 176 L168 206 C168 211, 162 214, 155 214 L65 214 C58 214, 52 211, 52 206 Z" fill="url(#${g})" stroke="${pal.trim}" stroke-width="2"/>
      ${detail}
    `;
  }

  renderFaceShape(a, skinGrad, skin) {
    if (a.faceShape === 'robotic') {
      return `<rect x="56" y="54" width="108" height="92" rx="26" fill="url(#${skinGrad})" stroke="#64748b" stroke-width="2.5"/>`;
    }
    if (a.faceShape === 'long_oval') {
      return `
        <path d="M97 136 L97 152 Q110 158 123 152 L123 136 Z" fill="${skin?.shade || '#bd8c64'}"/>
        <path d="M97 138 Q110 147 123 138 L123 144 Q110 151 97 144 Z" fill="rgba(95,55,28,0.26)"/>
        <path d="M72 82 C72 48, 148 48, 148 82 C148 111, 139 133, 124 142 Q110 149 96 142 C81 133, 72 111, 72 82 Z" fill="url(#${skinGrad})"/>
        <path d="M108.5 85 L106.5 106.5 Q110 112 113.5 106.5" fill="none" stroke="rgba(96,52,26,0.44)" stroke-width="1.9" stroke-linecap="round"/>
        <ellipse cx="106.5" cy="108.2" rx="1.7" ry="1" fill="rgba(85,44,22,0.34)"/>
        <ellipse cx="113.5" cy="108.2" rx="1.7" ry="1" fill="rgba(85,44,22,0.34)"/>
      `;
    }
    if (a.faceShape === 'square') {
      return `<rect x="60" y="54" width="100" height="92" rx="28" fill="url(#${skinGrad})"/>`;
    }
    if (a.faceShape === 'oval') {
      return `<rect x="64" y="50" width="92" height="96" rx="44" fill="url(#${skinGrad})"/>`;
    }
    if (a.faceShape === 'heart') {
      return `<path d="M62 84 C62 56, 158 56, 158 84 C158 122, 132 146, 110 146 C88 146, 62 122, 62 84 Z" fill="url(#${skinGrad})"/>`;
    }
    return `<rect x="60" y="54" width="100" height="92" rx="46" fill="url(#${skinGrad})"/>`;
  }

  renderBackHair(a, hairGrad) {
    if (a.accessory === 'ghutra_agal') return '';
    if (a.hairStyle === 'none' || a.hairStyle === 'buzz') return '';
    if (a.hairStyle === 'long') {
      return `
        <ellipse cx="110" cy="86" rx="60" ry="54" fill="url(#${hairGrad})"/>
        <path d="M52 90 L46 164 Q64 166 74 148 Z" fill="url(#${hairGrad})"/>
        <path d="M168 90 L174 164 Q156 166 146 148 Z" fill="url(#${hairGrad})"/>
      `;
    }
    return `<ellipse cx="110" cy="86" rx="58" ry="54" fill="url(#${hairGrad})"/>`;
  }

  renderBackAccessory(a) {
    if (a.accessory === 'ghutra_agal') {
      return `
        <path d="M64 62 Q110 32 156 62 L175 182 Q153 191 138 174 L136 144 L84 144 L82 174 Q67 191 45 182 Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M72 78 L64 176 M148 78 L156 176" fill="none" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/>
        <path d="M74 102 Q76 138 86 154 L134 154 Q144 138 146 102 Z" fill="#e2e8f0" opacity="0.55"/>
      `;
    }
    return '';
  }

  renderFrontHair(a, hairGrad) {
    if (a.accessory === 'ghutra_agal') return '';
    const hs = a.hairStyle;
    if (hs === 'none') return '';
    if (hs === 'buzz') {
      if (a.faceShape === 'long_oval') {
        return `
          <path d="M72 87 L70 72 C70 36, 150 36, 150 72 L148 87 L145 86 L143 68 C139 60, 128 58, 117 59 C110 59.5, 102 58.5, 93 60 C83 61, 77 63, 76 68 L75 86 Z" fill="url(#${hairGrad})"/>
          <path d="M90 50 Q110 45 130 50" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="2" stroke-linecap="round"/>
        `;
      }
      return `<path d="M62 78 C66 48, 154 48, 158 78 C140 66, 80 66, 62 78 Z" fill="url(#${hairGrad})"/>`;
    }
    if (hs === 'spiky') {
      return `<path d="M56 82 L64 46 L82 62 L102 36 L116 58 L138 38 L150 62 L164 48 L164 82 C146 66, 74 66, 56 82 Z" fill="url(#${hairGrad})"/>`;
    }
    if (hs === 'curly') {
      return `
        <circle cx="72" cy="64" r="16" fill="url(#${hairGrad})"/>
        <circle cx="94" cy="54" r="18" fill="url(#${hairGrad})"/>
        <circle cx="122" cy="54" r="18" fill="url(#${hairGrad})"/>
        <circle cx="146" cy="64" r="16" fill="url(#${hairGrad})"/>
      `;
    }
    if (hs === 'bob') {
      return `<path d="M54 84 C58 44, 162 44, 166 84 C146 68, 74 68, 54 84 Z" fill="url(#${hairGrad})"/>`;
    }
    if (hs === 'wild') {
      return `<path d="M54 84 C56 46, 164 46, 166 84 C150 66, 134 78, 120 62 C108 82, 88 78, 76 62 C66 76, 58 74, 54 84 Z" fill="url(#${hairGrad})"/>`;
    }
    return `
      <path d="M56 80 C62 46, 158 46, 164 80 C150 64, 134 72, 124 60 C114 74, 96 76, 86 62 C74 74, 62 72, 56 80 Z" fill="url(#${hairGrad})"/>
      <path d="M108 42 Q115 24 128 32 Q118 35 113 44" fill="none" stroke="${findOption('hairColor', a.hairColor).bottom}" stroke-width="4" stroke-linecap="round"/>
    `;
  }

  renderEyes(a, eyeHex, skinShade) {
    if (a.eyeShape === 'visor') {
      return `
        <g class="eyes">
          <rect x="68" y="84" width="84" height="24" rx="11" fill="#0f172a" stroke="${eyeHex}" stroke-width="2.5"/>
          <g class="eye-left" transform="translate(86, 96)">
            <ellipse class="eye-white" cx="0" cy="0" rx="10" ry="6" fill="${eyeHex}" opacity="0.9"/>
            <g class="pupil-group"><circle cx="0" cy="0" r="4" fill="#ffffff"/></g>
            <ellipse class="eyelid" cx="0" cy="0" rx="11" ry="0" fill="#0f172a"/>
          </g>
          <g class="eye-right" transform="translate(134, 96)">
            <ellipse class="eye-white" cx="0" cy="0" rx="10" ry="6" fill="${eyeHex}" opacity="0.9"/>
            <g class="pupil-group"><circle cx="0" cy="0" r="4" fill="#ffffff"/></g>
            <ellipse class="eyelid" cx="0" cy="0" rx="11" ry="0" fill="#0f172a"/>
          </g>
        </g>
      `;
    }

    if (a.eyeShape === 'almond') {
      return `
        <g class="eyes">
          <g class="eye-left" transform="translate(91, 90)">
            <path class="eye-white" d="M-9.5 0 Q0 -7.2 9.5 0 Q0 6.5 -9.5 0 Z" fill="#ffffff"/>
            <g class="pupil-group">
              <circle cx="0" cy="-0.2" r="4.6" fill="${eyeHex}"/>
              <circle cx="0" cy="-0.2" r="2.2" fill="#0f0f0f"/>
              <circle cx="1.6" cy="-1.6" r="1.4" fill="#ffffff"/>
            </g>
            <path d="M-9.8 0 Q0 -7.6 9.8 0" fill="none" stroke="#1e1b18" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M-8.5 -4.2 Q0 -9.2 8.5 -4.2" fill="none" stroke="rgba(90,50,28,0.28)" stroke-width="1.1" stroke-linecap="round"/>
            <ellipse class="eyelid" cx="0" cy="0" rx="10" ry="0" fill="${skinShade}"/>
          </g>
          <g class="eye-right" transform="translate(129, 90)">
            <path class="eye-white" d="M-9.5 0 Q0 -7.2 9.5 0 Q0 6.5 -9.5 0 Z" fill="#ffffff"/>
            <g class="pupil-group">
              <circle cx="0" cy="-0.2" r="4.6" fill="${eyeHex}"/>
              <circle cx="0" cy="-0.2" r="2.2" fill="#0f0f0f"/>
              <circle cx="1.6" cy="-1.6" r="1.4" fill="#ffffff"/>
            </g>
            <path d="M-9.8 0 Q0 -7.6 9.8 0" fill="none" stroke="#1e1b18" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M-8.5 -4.2 Q0 -9.2 8.5 -4.2" fill="none" stroke="rgba(90,50,28,0.28)" stroke-width="1.1" stroke-linecap="round"/>
            <ellipse class="eyelid" cx="0" cy="0" rx="10" ry="0" fill="${skinShade}"/>
          </g>
        </g>
      `;
    }

    const rx = a.eyeShape === 'wide' ? 12.5 : a.eyeShape === 'sharp' ? 11.5 : 11;
    const ry = a.eyeShape === 'anime' ? 14 : a.eyeShape === 'sharp' ? 9.5 : 12;
    const pr = a.eyeShape === 'anime' ? 7.8 : 6.8;

    return `
      <g class="eyes">
        <g class="eye-left" transform="translate(86, 97)">
          <ellipse class="eye-white" cx="0" cy="0" rx="${rx}" ry="${ry}" fill="#ffffff"/>
          <g class="pupil-group">
            <circle cx="0" cy="0" r="${pr}" fill="${eyeHex}"/>
            <circle cx="2.2" cy="-2.2" r="2.4" fill="#ffffff"/>
            <circle cx="-2" cy="2.2" r="1.1" fill="#ffffff" opacity="0.7"/>
          </g>
          <ellipse class="eyelid" cx="0" cy="0" rx="${rx + 0.5}" ry="0" fill="${skinShade}"/>
        </g>
        <g class="eye-right" transform="translate(134, 97)">
          <ellipse class="eye-white" cx="0" cy="0" rx="${rx}" ry="${ry}" fill="#ffffff"/>
          <g class="pupil-group">
            <circle cx="0" cy="0" r="${pr}" fill="${eyeHex}"/>
            <circle cx="2.2" cy="-2.2" r="2.4" fill="#ffffff"/>
            <circle cx="-2" cy="2.2" r="1.1" fill="#ffffff" opacity="0.7"/>
          </g>
          <ellipse class="eyelid" cx="0" cy="0" rx="${rx + 0.5}" ry="0" fill="${skinShade}"/>
        </g>
      </g>
    `;
  }

  renderFacialHair(a, hairGrad, hairBot) {
    if (a.facialHair === 'trimmed_mustache') {
      const yBase = a.faceShape === 'long_oval' ? 120.5 : 116;
      return `
        <path d="M95.5 ${yBase} Q102.5 ${yBase - 5.2} 109.2 ${yBase - 2.2} L110.8 ${yBase - 2.2} Q117.5 ${yBase - 5.2} 124.5 ${yBase} Q117.5 ${yBase + 2.2} 110 ${yBase + 0.3} Q102.5 ${yBase + 2.2} 95.5 ${yBase} Z" fill="url(#${hairGrad})" opacity="0.9"/>
        <path d="M104 142 Q110 144.2 116 142" fill="none" stroke="${hairBot}" stroke-width="1.3" opacity="0.22" stroke-linecap="round"/>
      `;
    }
    if (a.facialHair === 'stubble') {
      return `<path d="M74 128 Q110 150 146 128 Q144 142 110 145 Q76 142 74 128 Z" fill="${hairBot}" opacity="0.22"/>`;
    }
    if (a.facialHair === 'mustache') {
      return `<path d="M90 116 Q102 110 110 115 Q118 110 130 116 Q120 122 110 118 Q100 122 90 116 Z" fill="url(#${hairGrad})"/>`;
    }
    if (a.facialHair === 'goatee') {
      return `<path d="M98 134 Q110 150 122 134 Q118 144 110 145 Q102 144 98 134 Z" fill="url(#${hairGrad})"/>`;
    }
    if (a.facialHair === 'wizard_beard') {
      return `<path d="M84 126 Q110 182 136 126 Q142 156 110 178 Q78 156 84 126 Z" fill="url(#${hairGrad})"/>`;
    }
    return '';
  }

  renderAccessory(a, hairGrad) {
    switch (a.accessory) {
      case 'ghutra_agal':
        return `
          ${a.hairStyle !== 'none' ? `<path d="M77 65 Q110 56 143 65 L140 69 Q110 61 80 69 Z" fill="url(#${hairGrad || 'obsidian'})" opacity="0.9"/>` : ''}
          <path d="M64 65 Q110 52 156 65 C156 41, 134 32, 110 32 C86 32, 64 41, 64 65 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.6"/>
          <path d="M73 59 Q110 49 147 59" fill="none" stroke="#e2e8f0" stroke-width="1.5"/>
          <path d="M67 45 Q110 37 153 45" fill="none" stroke="#0f172a" stroke-width="6.5" stroke-linecap="round"/>
          <path d="M68 51 Q110 43 152 51" fill="none" stroke="#1e293b" stroke-width="5.8" stroke-linecap="round"/>
          <path d="M74 44 Q110 37 146 44" fill="none" stroke="#475569" stroke-width="1.4" stroke-dasharray="3 4" opacity="0.65"/>
        `;
      case 'headphones':
        return `
          <path d="M46 94 C46 42, 174 42, 174 94" fill="none" stroke="#1e293b" stroke-width="8" stroke-linecap="round"/>
          <path d="M46 94 C46 42, 174 42, 174 94" fill="none" stroke="var(--buddy-accent)" stroke-width="3" stroke-linecap="round" opacity="0.85"/>
          <rect x="40" y="84" width="14" height="32" rx="7" fill="#0f172a" stroke="var(--buddy-accent)" stroke-width="2.5"/>
          <rect x="166" y="84" width="14" height="32" rx="7" fill="#0f172a" stroke="var(--buddy-accent)" stroke-width="2.5"/>
        `;
      case 'glasses':
        return `
          <g stroke="#e2e8f0" stroke-width="2.5" fill="rgba(56,189,248,0.1)">
            <circle cx="86" cy="97" r="16"/>
            <circle cx="134" cy="97" r="16"/>
            <line x1="102" y1="97" x2="118" y2="97"/>
          </g>
        `;
      case 'goggles':
        return `
          <rect x="64" y="54" width="92" height="16" rx="8" fill="#1e293b"/>
          <circle cx="90" cy="62" r="11" fill="#0ea5e9" stroke="#e2e8f0" stroke-width="2.5"/>
          <circle cx="130" cy="62" r="11" fill="#0ea5e9" stroke="#e2e8f0" stroke-width="2.5"/>
        `;
      case 'tactical_helmet':
        return `
          <path d="M52 84 C52 38, 168 38, 168 84 L162 90 C130 78, 90 78, 58 90 Z" fill="#365314" stroke="#84cc16" stroke-width="2"/>
          <rect x="96" y="52" width="28" height="10" rx="3" fill="#1a2e05" stroke="#a3e635" stroke-width="1.5"/>
        `;
      case 'wizard_hat':
        return `
          <ellipse cx="110" cy="58" rx="70" ry="12" fill="#4c1d95" stroke="#facc15" stroke-width="2"/>
          <path d="M68 58 L112 8 L152 58 Z" fill="#5b21b6" stroke="#facc15" stroke-width="2"/>
          <polygon points="110,28 113,35 120,35 114,39 116,46 110,42 104,46 106,39 100,35 107,35" fill="#fde047"/>
        `;
      case 'police_cap':
        return `
          <path d="M62 64 C66 36, 154 36, 158 64 Z" fill="#1e3a8a" stroke="#38bdf8" stroke-width="2"/>
          <path d="M60 64 Q110 74 160 64" fill="none" stroke="#0f172a" stroke-width="7" stroke-linecap="round"/>
          <circle cx="110" cy="48" r="7" fill="#facc15"/>
        `;
      case 'space_helmet':
        return `
          <circle cx="110" cy="96" r="64" fill="rgba(186,230,253,0.16)" stroke="#cbd5e1" stroke-width="4"/>
          <path d="M68 62 Q86 48 106 54" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
        `;
      case 'halo_visor':
        return `
          <ellipse cx="110" cy="34" rx="34" ry="7" fill="none" stroke="#22d3ee" stroke-width="3"/>
          <path d="M58 96 L46 96 M162 96 L174 96" stroke="#22d3ee" stroke-width="3" stroke-linecap="round"/>
        `;
      case 'elf_ears':
        return `
          <polygon points="56,94 32,80 54,108" fill="#eef2ff" stroke="#94a3b8" stroke-width="1.5"/>
          <polygon points="164,94 188,80 166,108" fill="#eef2ff" stroke="#94a3b8" stroke-width="1.5"/>
          <path d="M64 68 Q110 56 156 68" fill="none" stroke="#34d399" stroke-width="3"/>
          <circle cx="110" cy="61" r="4.5" fill="#34d399"/>
        `;
      case 'ninja_headband':
        return `
          <rect x="57" y="64" width="106" height="14" rx="5" fill="#1e293b"/>
          <rect x="94" y="65" width="32" height="12" rx="3" fill="#94a3b8" stroke="#334155" stroke-width="1.5"/>
        `;
      case 'pirate_hat':
        return `
          <path d="M46 68 Q110 18 174 68 Q144 58 110 62 Q76 58 46 68 Z" fill="#1e1b4b" stroke="#f59e0b" stroke-width="2.2"/>
          <circle cx="110" cy="46" r="6" fill="#f8fafc"/>
        `;
      case 'eyepatch':
        return `
          <line x1="66" y1="84" x2="154" y2="108" stroke="#0f172a" stroke-width="3"/>
          <ellipse cx="86" cy="97" rx="14" ry="12" fill="#0f172a"/>
        `;
      default:
        return '';
    }
  }

  render() {
    const a = this.appearance;
    const skin = findOption('skinTone', a.skinTone);
    const hair = findOption('hairColor', a.hairColor);
    const outfit = findOption('outfitColor', a.outfitColor);
    const eye = findOption('eyeColor', a.eyeColor);

    const glowId = `buddyGlow-${this.uid}`;
    const outfitGrad = `outfitGrad-${this.uid}`;
    const skinGrad = `skinGrad-${this.uid}`;
    const hairGrad = `hairGrad-${this.uid}`;

    this.container.innerHTML = `
      <svg class="buddy-svg mood-${this.mood}" viewBox="0 0 220 230" width="${Math.round(210 * this.scale)}" height="${Math.round(220 * this.scale)}" xmlns="http://www.w3.org/2000/svg" style="--buddy-accent:${this.accentColor}">
        <defs>
          <radialGradient id="${glowId}" cx="50%" cy="55%" r="50%">
            <stop offset="0%" stop-color="var(--buddy-accent)" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="var(--buddy-accent)" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${outfitGrad}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${outfit.primary}"/>
            <stop offset="100%" stop-color="${outfit.secondary}"/>
          </linearGradient>
          <linearGradient id="${skinGrad}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${skin.base}"/>
            <stop offset="100%" stop-color="${skin.shade}"/>
          </linearGradient>
          <linearGradient id="${hairGrad}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${hair.top}"/>
            <stop offset="100%" stop-color="${hair.bottom}"/>
          </linearGradient>
          <pattern id="plaidPat-${this.uid}" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect x="4" y="0" width="1.5" height="16" fill="rgba(78,52,26,0.24)"/>
            <rect x="12" y="0" width="0.8" height="16" fill="rgba(78,52,26,0.14)"/>
            <rect x="0" y="6" width="16" height="1.2" fill="rgba(78,52,26,0.2)"/>
            <rect x="0" y="14" width="16" height="0.8" fill="rgba(255,244,228,0.16)"/>
          </pattern>
          <clipPath id="torsoClip-${this.uid}">
            <path d="M56 176 C56 148, 82 142, 110 142 C138 142, 164 148, 164 176 L168 206 C168 211, 162 214, 155 214 L65 214 C58 214, 52 211, 52 206 Z"/>
          </clipPath>
        </defs>

        <ellipse class="aura" cx="110" cy="135" rx="85" ry="78" fill="url(#${glowId})"/>
        <ellipse class="ground-shadow" cx="110" cy="216" rx="54" ry="8" fill="rgba(0,0,0,0.35)"/>

        <g class="buddy-body">
          ${this.renderOutfit(a, outfit)}

          <g class="arm-left">
            <path d="M58 164 C38 172, 34 190, 48 196 C58 200, 68 190, 66 176" fill="${outfit.primary}" stroke="${outfit.trim}" stroke-width="2" stroke-linecap="round"/>
            ${a.clothing === 'plaid_shirt' ? `<path d="M58 164 C38 172, 34 190, 48 196 C58 200, 68 190, 66 176" fill="url(#plaidPat-${this.uid})"/>` : ''}
            <circle cx="48" cy="193" r="9" fill="url(#${skinGrad})"/>
          </g>
          <g class="arm-right">
            <path d="M162 164 C182 172, 186 190, 172 196 C162 200, 152 190, 154 176" fill="${outfit.primary}" stroke="${outfit.trim}" stroke-width="2" stroke-linecap="round"/>
            ${a.clothing === 'plaid_shirt' ? `<path d="M162 164 C182 172, 186 190, 172 196 C162 200, 152 190, 154 176" fill="url(#plaidPat-${this.uid})"/>` : ''}
            <circle cx="172" cy="193" r="9" fill="url(#${skinGrad})"/>
          </g>

          <g class="buddy-head">
            ${this.renderBackAccessory(a)}
            ${this.renderBackHair(a, hairGrad)}
            ${
              a.faceShape === 'long_oval'
                ? `<path d="M75 86 C64 85, 62 99, 68 107 C71 110, 75 107, 77 103 L77 86 Z" fill="url(#${skinGrad})"/><path d="M70 91 C67 93, 67 100, 71 103" fill="none" stroke="rgba(110,62,34,0.34)" stroke-width="1.3" stroke-linecap="round"/><path d="M145 86 C156 85, 158 99, 152 107 C149 110, 145 107, 143 103 L143 86 Z" fill="url(#${skinGrad})"/><path d="M150 91 C153 93, 153 100, 149 103" fill="none" stroke="rgba(110,62,34,0.34)" stroke-width="1.3" stroke-linecap="round"/>`
                : `<circle cx="53" cy="100" r="10" fill="url(#${skinGrad})"/><circle cx="167" cy="100" r="10" fill="url(#${skinGrad})"/>`
            }
            ${this.renderFaceShape(a, skinGrad, skin)}

            <ellipse class="blush" cx="80" cy="111" rx="7.5" ry="4" fill="#fb7185" opacity="${a.faceShape === 'long_oval' ? '0.05' : '0.35'}"/>
            <ellipse class="blush" cx="140" cy="111" rx="7.5" ry="4" fill="#fb7185" opacity="${a.faceShape === 'long_oval' ? '0.05' : '0.35'}"/>

            ${this.renderEyes(a, eye.hex, skin.shade)}
            ${this.renderFacialHair(a, hairGrad, hair.bottom)}

            <path class="brow-left" d="${a.faceShape === 'long_oval' || a.eyeShape === 'almond' ? 'M79 79 Q91 74 103 79' : 'M74 79 Q86 75 97 79'}" fill="none" stroke="${hair.bottom}" stroke-width="${a.faceShape === 'long_oval' || a.eyeShape === 'almond' ? '5.2' : '3.6'}" stroke-linecap="round"/>
            <path class="brow-right" d="${a.faceShape === 'long_oval' || a.eyeShape === 'almond' ? 'M117 79 Q129 74 141 79' : 'M123 79 Q134 75 146 79'}" fill="none" stroke="${hair.bottom}" stroke-width="${a.faceShape === 'long_oval' || a.eyeShape === 'almond' ? '5.2' : '3.6'}" stroke-linecap="round"/>

            <g class="mouth-group" transform="translate(110, ${a.faceShape === 'long_oval' ? 129 : 124})">
              <path class="mouth-shape" d="${a.faceShape === 'long_oval' ? 'M-9 0 Q0 5 9 0' : 'M-11 -1 Q0 9 11 -1'}" fill="none" stroke="${a.faceShape === 'long_oval' ? '#8c3b2b' : '#7c2d12'}" stroke-width="${a.faceShape === 'long_oval' ? '2.5' : '3.2'}" stroke-linecap="round"/>
            </g>

            ${this.renderFrontHair(a, hairGrad)}
            ${this.renderAccessory(a, hairGrad)}
          </g>

          <g class="prop prop-coffee" opacity="0">
            <rect x="166" y="176" width="22" height="24" rx="4" fill="#f8fafc" stroke="#94a3b8" stroke-width="2"/>
            <path d="M188 182 C195 182, 195 194, 188 194" fill="none" stroke="#f8fafc" stroke-width="3"/>
            <path class="steam" d="M172 171 Q175 164 172 158 M180 171 Q183 164 180 158" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
          </g>
          <g class="prop prop-megaphone" opacity="0">
            <polygon points="154,132 192,114 192,150" fill="#ef4444" stroke="#fee2e2" stroke-width="2" stroke-linejoin="round"/>
            <rect x="148" y="130" width="9" height="12" rx="2" fill="#334155"/>
            <path d="M198 122 L208 117 M200 132 L212 132 M198 142 L208 147" stroke="#fbbf24" stroke-width="3" stroke-linecap="round"/>
          </g>
          <g class="prop prop-anger" opacity="0">
            <path d="M156 54 Q162 60 156 66 M168 54 Q162 60 168 66 M154 60 Q162 56 170 60" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linecap="round"/>
          </g>
          <g class="prop prop-sweat" opacity="0">
            <path d="M164 74 C164 74, 171 84, 164 89 C157 84, 164 74, 164 74 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.5"/>
          </g>
          <g class="prop prop-sparkles" opacity="0">
            <path d="M36 56 L39 63 L46 66 L39 69 L36 76 L33 69 L26 66 L33 63 Z" fill="#fde047"/>
            <path d="M184 46 L186 51 L191 53 L186 55 L184 60 L182 55 L177 53 L182 51 Z" fill="#38bdf8"/>
          </g>
          <g class="prop prop-zzz" opacity="0">
            <text x="166" y="64" fill="#93c5fd" font-size="16" font-weight="800" font-family="system-ui">Z</text>
            <text x="179" y="50" fill="#bfdbfe" font-size="12" font-weight="800" font-family="system-ui">z</text>
          </g>
        </g>

        <g class="burst-layer"></g>
      </svg>
    `;

    this.svg = this.container.querySelector('.buddy-svg');
    this.browLeft = this.container.querySelector('.brow-left');
    this.browRight = this.container.querySelector('.brow-right');
    this.mouthGroup = this.container.querySelector('.mouth-group');
    this.eyelids = this.container.querySelectorAll('.eyelid');
    this.pupils = this.container.querySelectorAll('.pupil-group');
    this.blushes = this.container.querySelectorAll('.blush');
    this.burstLayer = this.container.querySelector('.burst-layer');
  }

  startBlinking() {
    const scheduleBlink = () => {
      if (this.destroyed) return;
      const delay = 2400 + Math.random() * 3200;
      this.blinkTimeout = setTimeout(() => {
        if (this.destroyed) return;
        if (this.mood !== 'sleeping' && this.mood !== 'drowsy') {
          this.eyelids.forEach((lid) => lid.setAttribute('ry', '12'));
          setTimeout(() => {
            if (!this.destroyed && this.mood !== 'sleeping' && this.mood !== 'drowsy') {
              this.eyelids.forEach((lid) => lid.setAttribute('ry', '0'));
            }
          }, 130);
        }
        scheduleBlink();
      }, delay);
    };
    scheduleBlink();
  }

  setGaze(x = 0, y = 0) {
    const dx = Math.max(-3.5, Math.min(3.5, x));
    const dy = Math.max(-3, Math.min(3, y));
    this.pupils.forEach((p) => p.setAttribute('transform', `translate(${dx.toFixed(1)}, ${dy.toFixed(1)})`));
  }

  setFeeling(feeling) {
    this.feeling = feeling || 'calm';
    if (this.blushes) {
      const isPortrait = this.appearance?.faceShape === 'long_oval';
      const warmOpacity = isPortrait
        ? this.feeling === 'proud' || this.feeling === 'excited'
          ? '0.15'
          : '0.05'
        : this.feeling === 'proud' || this.feeling === 'excited'
          ? '0.62'
          : this.feeling === 'warm'
            ? '0.48'
            : '0.32';
      this.blushes.forEach((b) => b.setAttribute('opacity', warmOpacity));
    }
    this.updateFaceParts();
  }

  setMouthLevel(level, shape = null) {
    this.hasLiveAudioSync = true;
    this.mouthLevel = Math.max(0, Math.min(1, Number(level) || 0));
    this.mouthShape =
      shape ||
      (this.mouthLevel <= 0.05
        ? 'closed'
        : this.mouthLevel > 0.65
          ? 'wide'
          : this.mouthLevel > 0.3
            ? 'mid'
            : 'narrow');
    this.updateFaceParts();
  }

  setSpeaking(isSpeaking) {
    this.speaking = Boolean(isSpeaking);
    if (this.svg) {
      this.svg.classList.toggle('is-speaking', this.speaking);
    }
    if (this.speaking) {
      if (!this.speakInterval) {
        const cadence = [0.4, 0.75, 0.25, 0.85, 0.5, 0.15];
        let step = 0;
        this.speakInterval = setInterval(() => {
          if (this.hasLiveAudioSync) return;
          this.mouthLevel = cadence[step % cadence.length];
          this.mouthShape = this.mouthLevel > 0.65 ? 'wide' : this.mouthLevel > 0.3 ? 'mid' : 'narrow';
          step += 1;
          this.updateFaceParts();
        }, 115);
      }
    } else {
      if (this.speakInterval) {
        clearInterval(this.speakInterval);
        this.speakInterval = null;
      }
      this.hasLiveAudioSync = false;
      this.mouthLevel = 0;
      this.mouthShape = 'closed';
      this.updateFaceParts();
    }
  }

  setMood(mood) {
    this.mood = mood || 'idle';
    if (!this.svg) return;
    this.svg.setAttribute('class', `buddy-svg mood-${this.mood}${this.speaking ? ' is-speaking' : ''}`);
    this.updateFaceParts();
    this.updateProps();

    if (this.mood === 'celebrating') {
      this.triggerBurst('confetti');
    } else if (this.mood === 'happy' || this.mood === 'encouraging' || this.mood === 'notification') {
      this.triggerBurst('sparkles');
    } else if (this.mood === 'shouting' || this.mood === 'dramatic') {
      this.triggerBurst('shock');
    }
  }

  updateFaceParts() {
    if (!this.browLeft || !this.mouthGroup) return;

    const mood = this.mood;
    const isPortrait = this.appearance?.faceShape === 'long_oval' || this.appearance?.eyeShape === 'almond';
    if (mood === 'shouting' || mood === 'dramatic' || mood === 'annoyed') {
      this.browLeft.setAttribute('d', isPortrait ? 'M79 75 L103 83' : 'M73 73 L97 83');
      this.browRight.setAttribute('d', isPortrait ? 'M141 75 L117 83' : 'M147 73 L123 83');
    } else if (mood === 'error') {
      this.browLeft.setAttribute('d', isPortrait ? 'M79 82 L103 75' : 'M74 82 L97 75');
      this.browRight.setAttribute('d', isPortrait ? 'M141 82 L117 75' : 'M146 82 L123 75');
    } else if (mood === 'nudge' || mood === 'thinking' || mood === 'listening') {
      this.browLeft.setAttribute('d', isPortrait ? 'M79 80 Q91 75 103 80' : 'M74 80 Q86 76 97 80');
      this.browRight.setAttribute('d', isPortrait ? 'M117 75 Q129 70 141 77' : 'M123 73 Q134 69 146 76');
    } else if (mood === 'happy' || mood === 'celebrating' || mood === 'encouraging' || mood === 'notification') {
      this.browLeft.setAttribute('d', isPortrait ? 'M79 76 Q91 69 103 76' : 'M74 74 Q86 68 97 74');
      this.browRight.setAttribute('d', isPortrait ? 'M117 76 Q129 69 141 76' : 'M123 74 Q134 68 146 74');
    } else if (mood === 'sleeping' || mood === 'drowsy') {
      this.browLeft.setAttribute('d', isPortrait ? 'M79 82 Q91 84 103 82' : 'M74 82 Q86 84 97 82');
      this.browRight.setAttribute('d', isPortrait ? 'M117 82 Q129 84 141 82' : 'M123 82 Q134 84 146 82');
    } else {
      this.browLeft.setAttribute('d', isPortrait ? 'M79 79 Q91 74 103 79' : 'M74 79 Q86 75 97 79');
      this.browRight.setAttribute('d', isPortrait ? 'M117 79 Q129 74 141 79' : 'M123 79 Q134 75 146 79');
    }

    if (mood === 'sleeping') {
      this.eyelids.forEach((lid) => lid.setAttribute('ry', '12'));
    } else if (mood === 'drowsy') {
      this.eyelids.forEach((lid) => lid.setAttribute('ry', '7'));
    } else {
      this.eyelids.forEach((lid) => lid.setAttribute('ry', '0'));
    }

    if (this.speaking) {
      if (this.hasLiveAudioSync && (this.mouthShape === 'closed' || this.mouthLevel <= 0.05)) {
        this.mouthGroup.innerHTML = `<path d="M-8.5 0 Q0 3 8.5 0" fill="none" stroke="#7c2d12" stroke-width="2.4" stroke-linecap="round"/>`;
        return;
      }
      if (this.mouthLevel > 0.05) {
        const isShout = mood === 'shouting' || mood === 'dramatic';
        if (this.mouthShape === 'round') {
          const r = isShout ? 7.5 : 5.8;
          this.mouthGroup.innerHTML = `<ellipse cx="0" cy="2" rx="${r}" ry="${r + 0.8}" fill="#7f1d1d" stroke="#450a0a" stroke-width="2"/>`;
        } else if (this.mouthShape === 'wide' || this.mouthLevel > 0.65 || (isShout && this.mouthLevel > 0.35)) {
          const rx = isShout ? 13 : 10;
          const ry = isShout ? 10 : 7.8;
          this.mouthGroup.innerHTML = `<ellipse cx="0" cy="2" rx="${rx}" ry="${ry}" fill="#7f1d1d" stroke="#450a0a" stroke-width="2"/><path d="M-6 5.5 Q0 2 6 5.5" fill="#fb7185"/>`;
        } else if (this.mouthShape === 'mid' || this.mouthLevel > 0.32) {
          this.mouthGroup.innerHTML = `<ellipse cx="0" cy="1.5" rx="8.2" ry="4.8" fill="#991b1b" stroke="#7c2d12" stroke-width="1.9"/>`;
        } else {
          this.mouthGroup.innerHTML = `<ellipse cx="0" cy="1" rx="6" ry="2.6" fill="#991b1b" stroke="#7c2d12" stroke-width="1.7"/>`;
        }
        return;
      }
    }

    if (mood === 'shouting' || mood === 'dramatic') {
      this.mouthGroup.innerHTML = `<path d="M-14 4 Q0 -8 14 4 Q0 14 -14 4 Z" fill="#7f1d1d" stroke="#450a0a" stroke-width="2"/>`;
    } else if (mood === 'annoyed' || mood === 'error') {
      this.mouthGroup.innerHTML = `<path d="M-11 2 Q0 -4 11 2" fill="none" stroke="#7c2d12" stroke-width="3.2" stroke-linecap="round"/>`;
    } else if (mood === 'nudge' || mood === 'thinking' || mood === 'listening') {
      this.mouthGroup.innerHTML = `<circle cx="3" cy="2" r="4.2" fill="#9a3412"/>`;
    } else if (mood === 'celebrating' || mood === 'happy' || mood === 'notification') {
      this.mouthGroup.innerHTML = `<path d="M-13 -2 Q0 13 13 -2 Z" fill="#be123c" stroke="#7c2d12" stroke-width="2"/>`;
    } else if (mood === 'break' || mood === 'encouraging' || mood === 'focused') {
      this.mouthGroup.innerHTML = `<path d="M-10 -1 Q0 8 10 -1" fill="none" stroke="#7c2d12" stroke-width="3.2" stroke-linecap="round"/>`;
    } else if (mood === 'sleeping' || mood === 'drowsy') {
      this.mouthGroup.innerHTML = `<ellipse cx="0" cy="2" rx="4" ry="3" fill="#7c2d12"/>`;
    } else {
      this.mouthGroup.innerHTML = `<path d="M-9 0 Q0 6 9 0" fill="none" stroke="#7c2d12" stroke-width="3" stroke-linecap="round"/>`;
    }
  }

  updateProps() {
    const show = (cls, visible) => {
      const el = this.container.querySelector(`.${cls}`);
      if (el) el.setAttribute('opacity', visible ? '1' : '0');
    };
    show('prop-coffee', this.mood === 'break');
    show('prop-megaphone', this.mood === 'dramatic');
    show('prop-anger', this.mood === 'shouting' || this.mood === 'annoyed');
    show('prop-sweat', this.mood === 'nudge' || this.mood === 'drowsy' || this.mood === 'error');
    show('prop-sparkles', this.mood === 'happy' || this.mood === 'celebrating' || this.mood === 'encouraging' || this.mood === 'notification');
    show('prop-zzz', this.mood === 'sleeping' || this.mood === 'drowsy');
  }

  triggerBurst(type) {
    if (!this.burstLayer) return;
    this.burstLayer.innerHTML = '';
    const colors =
      type === 'shock'
        ? ['#ef4444', '#f59e0b', '#fbbf24']
        : ['#fde047', '#38bdf8', '#f472b6', '#34d399', '#a78bfa'];

    const count = type === 'confetti' ? 14 : 7;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const dist = 62 + Math.random() * 36;
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist - 12;
      const color = colors[i % colors.length];
      const particle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      particle.setAttribute('cx', '110');
      particle.setAttribute('cy', '105');
      particle.setAttribute('r', type === 'confetti' ? '4.5' : '3.5');
      particle.setAttribute('fill', color);
      particle.style.setProperty('--tx', `${tx.toFixed(1)}px`);
      particle.style.setProperty('--ty', `${ty.toFixed(1)}px`);
      particle.setAttribute('class', 'burst-particle');
      this.burstLayer.appendChild(particle);
    }

    if (this.burstTimeout) clearTimeout(this.burstTimeout);
    this.burstTimeout = setTimeout(() => {
      if (this.burstLayer && !this.destroyed) this.burstLayer.innerHTML = '';
    }, 950);
  }
}
