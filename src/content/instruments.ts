/** Le cartel statique et son module différé partagent le même identifiant. */
export const INSTRUMENTS = {
  galaxy: { id: 'galaxy-observatory', css: 'observatory', text: 'observatory' },
  ludora: { id: 'ludora-sync-lab', css: 'sync-lab', text: 'syncLab' },
  magnotes: {
    id: 'magnotes-knowledge-lab',
    css: 'knowledge',
    text: 'knowledge',
  },
  imagegeneratorlocal: {
    id: 'aigen-execution-lab',
    css: 'execution',
    text: 'execution',
  },
  siteguardian: {
    id: 'siteguardian-resilience-lab',
    css: 'resilience',
    text: 'resilience',
  },
} as const;
