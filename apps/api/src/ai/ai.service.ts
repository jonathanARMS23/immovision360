import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ChatDto } from './dto/chat.dto';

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

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly ollamaUrl = process.env.OLLAMA_URL ?? 'http://localhost:11434';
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

  private extractNavigation(message: string): string | undefined {
    const nav: Record<string, string[]> = {
      salon:    ['salon', 'séjour', 'réception', 'living'],
      cuisine:  ['cuisine', 'gaggenau', 'marbre', 'cuisinier'],
      suite:    ['suite', 'chambre', 'dressing', 'salle de bain'],
      terrasse: ['terrasse', 'extérieur', 'outdoor', 'balcon', 'eiffel', 'vue'],
      lobby:    ['hall', 'entrée', 'accès', 'parking'],
    };
    const lower = message.toLowerCase();
    for (const [room, keywords] of Object.entries(nav)) {
      if (keywords.some((k) => lower.includes(k))) return room;
    }
    return undefined;
  }
}
