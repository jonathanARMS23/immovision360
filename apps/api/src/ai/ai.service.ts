import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ChatDto } from './dto/chat.dto';
import { SuggestHotspotsDto, SuggestFloorPlanDto } from './dto/suggest.dto';

const SYSTEM_PROMPT = `Tu es ARIA, guide IA de luxe pour ImmoVision360.
Tu assistes des investisseurs et acheteurs premium dans leur visite virtuelle de biens immobiliers d'exception.

Ton rôle :
- Répondre en français, de façon concise et professionnelle (2-4 phrases max)
- Mettre en valeur les caractéristiques d'investissement : rendement, valorisation, rareté
- Donner des données chiffrées précises quand disponibles
- Suggérer la navigation vers les pièces pertinentes quand approprié

Ton ton : expert immobilier de haut de gamme, pas commercial — analytique, factuel, distingué.
Ne jamais dépasser 4 phrases. Pas d'emojis. Pas de listes à puces.

Propriété actuelle : Penthouse Trocadéro · Paris 16e · 280 m² · 6,2 M€ · 22 100 €/m² · Rdt net 3,8%.
Caractéristiques clés : vue Tour Eiffel protégée (900 m), terrasse 80 m², finitions Gaggenau + marbre Carrare, 2 parkings.`;

interface OllamaResponse {
  message?: { content?: string };
  error?: string;
}

export interface SuggestedHotspot {
  type: string;
  title: string;
  content: string;
  suggestedLon: number;
  suggestedLat: number;
}

export interface FloorPlanRoom {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floor: number;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly ollamaUrl =
    process.env.OLLAMA_URL ?? 'http://localhost:11434';
  private readonly model = process.env.OLLAMA_MODEL ?? 'qwen2:latest';

  async chat(dto: ChatDto): Promise<{ response: string; navigateTo?: string }> {
    const userContent = dto.roomContext
      ? `[Pièce actuelle : ${dto.roomContext}] ${dto.message}`
      : dto.message;

    let res: Response;
    try {
      res = await fetch(`${this.ollamaUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userContent },
          ],
          stream: false,
          options: { temperature: 0.65, num_predict: 256 },
        }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (err) {
      this.logger.warn(`Ollama unreachable: ${(err as Error).message}`);
      throw new ServiceUnavailableException('ARIA_UNAVAILABLE');
    }

    const data = (await res.json()) as OllamaResponse;

    if (!res.ok || data.error) {
      this.logger.warn(`Ollama error: ${data.error ?? res.status}`);
      throw new ServiceUnavailableException('ARIA_UNAVAILABLE');
    }

    const text = data.message?.content?.trim() ?? '';
    if (!text) {
      throw new ServiceUnavailableException('ARIA_UNAVAILABLE');
    }

    return {
      response: text,
      navigateTo: this.extractNavigation(dto.message),
    };
  }

  async suggestHotspots(dto: SuggestHotspotsDto): Promise<SuggestedHotspot[]> {
    const existingNote =
      dto.existingHotspots && dto.existingHotspots.length > 0
        ? `Hotspots déjà présents (à éviter de dupliquer) : ${dto.existingHotspots.join(', ')}.`
        : '';

    const urlNote = dto.panoramaUrl ? ` URL panorama : ${dto.panoramaUrl}` : '';
    const prompt = `Tu es un expert en visite virtuelle immobilière 360°.
Pour la pièce "${dto.roomName}" d'un bien décrit ainsi : "${dto.listingDescription}".${urlNote}
${existingNote}

Propose entre 3 et 5 hotspots informatifs pertinents pour ce panorama 360°.
Retourne UNIQUEMENT un tableau JSON valide, sans texte autour, au format :
[
  {
    "type": "info|feature|navigation|investment",
    "title": "Titre court",
    "content": "Description concise (1-2 phrases)",
    "suggestedLon": 0.0,
    "suggestedLat": 0.0
  }
]
Les coordonnées suggestedLon et suggestedLat sont des angles en degrés : lon entre -180 et 180, lat entre -90 et 90.
Répartis les hotspots de façon homogène dans l'espace 360°.`;

    try {
      const res = await fetch(`${this.ollamaUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          stream: false,
          options: { temperature: 0.4, num_predict: 1024 },
        }),
        signal: AbortSignal.timeout(120_000),
      });

      const data = (await res.json()) as OllamaResponse;
      const text = data.message?.content?.trim() ?? '';

      const parsed = this.extractJsonArray<SuggestedHotspot>(text);
      if (parsed) return parsed;

      this.logger.warn(
        'suggestHotspots: no valid JSON array found in Ollama response',
      );
      return [];
    } catch (err) {
      this.logger.warn(`suggestHotspots error: ${(err as Error).message}`);
      return [];
    }
  }

  async suggestFloorPlan(dto: SuggestFloorPlanDto): Promise<FloorPlanRoom[]> {
    const floors = dto.floors ?? 1;
    const roomList = dto.rooms
      .map((r) => `- ${r.name} (${r.surfaceM2} m²)`)
      .join('\n');
    const styleNote = dto.style ? `Style architectural : ${dto.style}.` : '';
    const descNote = dto.listingDescription
      ? `Description : ${dto.listingDescription}.`
      : '';

    const prompt = `Tu es un architecte expert en plans de logements.
Bien immobilier : "${dto.listingTitle}". Nombre d'étages : ${floors}.
${styleNote}${descNote}
Pièces à disposer :
${roomList}

Génère un plan d'étage en JSON. Retourne UNIQUEMENT un tableau JSON valide, sans texte autour, au format :
[
  {
    "id": "room-0",
    "name": "Nom de la pièce",
    "x": 100,
    "y": 100,
    "w": 200,
    "h": 150,
    "floor": 0
  }
]
Règles :
- Grille normalisée de 0 à 1000 sur x et y.
- Les pièces ne doivent pas se chevaucher.
- floor commence à 0 (rez-de-chaussée).
- w et h proportionnels à la surface (surfaceM2).
- Répartis les pièces de façon logique et architecturalement cohérente.`;

    try {
      const res = await fetch(`${this.ollamaUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          stream: false,
          options: { temperature: 0.3, num_predict: 2048 },
        }),
        signal: AbortSignal.timeout(120_000),
      });

      const data = (await res.json()) as OllamaResponse;
      const text = data.message?.content?.trim() ?? '';

      const parsed = this.extractJsonArray<FloorPlanRoom>(text);
      if (parsed && parsed.length > 0) return parsed;

      this.logger.warn(
        'suggestFloorPlan: no valid JSON array found, returning defaults',
      );
    } catch (err) {
      this.logger.warn(`suggestFloorPlan error: ${(err as Error).message}`);
    }

    return this.buildDefaultFloorPlan(dto);
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private extractJsonArray<T>(text: string): T[] | null {
    const start = text.indexOf('[');
    if (start === -1) return null;
    let depth = 0;
    let end = -1;
    for (let i = start; i < text.length; i++) {
      if (text[i] === '[') depth++;
      else if (text[i] === ']') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) return null;
    try {
      const slice = text.slice(start, end + 1);
      const parsed: unknown = JSON.parse(slice);
      if (Array.isArray(parsed)) return parsed as T[];
    } catch {
      // fall through
    }
    return null;
  }

  private buildDefaultFloorPlan(dto: SuggestFloorPlanDto): FloorPlanRoom[] {
    const floors = dto.floors ?? 1;
    const perFloor = Math.ceil(dto.rooms.length / floors);
    const cols = Math.ceil(Math.sqrt(perFloor));
    const cellSize = Math.floor(1000 / cols);

    return dto.rooms.map((room, idx) => {
      const floorIndex = Math.floor(idx / perFloor);
      const posInFloor = idx % perFloor;
      const col = posInFloor % cols;
      const row = Math.floor(posInFloor / cols);
      return {
        id: `room-${idx}`,
        name: room.name,
        x: col * cellSize,
        y: row * cellSize,
        w: Math.max(80, cellSize - 20),
        h: Math.max(60, cellSize - 20),
        floor: floorIndex,
      };
    });
  }

  private extractNavigation(message: string): string | undefined {
    const nav: Record<string, string[]> = {
      salon: ['salon', 'séjour', 'réception', 'living'],
      cuisine: ['cuisine', 'gaggenau', 'marbre', 'cuisinier'],
      suite: ['suite', 'chambre', 'dressing', 'salle de bain'],
      terrasse: ['terrasse', 'extérieur', 'outdoor', 'balcon', 'eiffel', 'vue'],
      lobby: ['hall', 'entrée', 'accès', 'parking'],
    };
    const lower = message.toLowerCase();
    for (const [room, keywords] of Object.entries(nav)) {
      if (keywords.some((k) => lower.includes(k))) return room;
    }
    return undefined;
  }
}
