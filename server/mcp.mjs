import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { openDatabase } from './database.mjs';

const db = openDatabase();
const server = new McpServer(
  { name: 'reptrx', version: '1.0.0' },
  {
    instructions:
      'REPTRX recibe sesiones realizadas y medidas corporales para revisión en la app. Consulta list_profiles y recent_submissions antes de enviar. No inventes fecha, peso, repeticiones, RIR, descanso ni perfiles. Pregunta si faltan datos. No registres una rutina propuesta como entrenamiento realizado. Conserva el mismo ID al reenviar o corregir un registro. Nunca afirmes que está importado si el resultado dice pending. No lee conversaciones ni escucha automáticamente.',
  },
);
const text = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
const safe = (fn) => async (args) => {
  try {
    return text(fn(args));
  } catch (e) {
    return { ...text({ error: e.message }), isError: true };
  }
};
const read = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const write = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
const id = z.string().trim().min(1).max(200);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe('Fecha real AAAA-MM-DD; pregunta al usuario si no se conoce.');
const notes = z.string().max(5000).optional();
server.registerTool(
  'list_profiles',
  {
    description:
      'Consulta los perfiles personales vinculados antes de registrar datos. No crees perfiles ni supongas su identidad.',
    inputSchema: {},
    annotations: read,
  },
  safe(() => ({ profiles: db.listProfiles() })),
);
server.registerTool(
  'recent_submissions',
  {
    description:
      'Consulta los últimos envíos de este perfil para reutilizar IDs al reenviar o corregir. No es el historial completo del navegador.',
    inputSchema: { profile_id: id },
    annotations: read,
  },
  safe(({ profile_id }) => ({ submissions: db.recent(profile_id) })),
);
server.registerTool(
  'submit_workout',
  {
    description:
      'Envía una sesión REALIZADA a la bandeja de REPTRX para revisión, solo a petición del usuario. No uses para planes futuros. Reutiliza ID en reintentos/correcciones y envía la sesión completa.',
    inputSchema: {
      id: id.describe('ID estable para esta sesión; reutilizar al corregir o reenviar.'),
      profile_id: id,
      performed_at: date,
      title: z.string().min(1).max(500),
      notes,
      sets: z
        .array(
          z.object({
            exercise_name: z.string().min(1).max(500),
            set_order: z.number().int().positive(),
            weight_kg: z.number().min(0).max(10000),
            reps: z.number().int().positive().max(10000),
            rir: z.number().min(0).max(10).optional(),
            rest_seconds: z
              .number()
              .int()
              .min(0)
              .max(3600)
              .optional()
              .describe('Descanso posterior a esta serie, en segundos. No inventar.'),
            notes,
          }),
        )
        .min(1)
        .max(500),
    },
    annotations: write,
  },
  safe((record) => db.submit('workout', record)),
);
server.registerTool(
  'submit_measurement',
  {
    description:
      'Envía medidas reales a la bandeja de REPTRX. Omite medidas desconocidas, no las inventes. Conserva ID al corregir y envía todos los valores a conservar.',
    inputSchema: {
      id,
      profile_id: id,
      measured_at: date,
      notes,
      ...Object.fromEntries(
        [
          'weight_kg',
          'shoulders_cm',
          'chest_cm',
          'flexed_arm_cm',
          'forearm_cm',
          'waist_cm',
          'glutes_cm',
          'thigh_cm',
          'calf_cm',
        ].map((key) => [key, z.number().positive().max(10000).optional()]),
      ),
    },
    annotations: write,
  },
  safe((record) => db.submit('measurement', record)),
);
process.on('exit', () => db.close());
await server.connect(new StdioServerTransport());
