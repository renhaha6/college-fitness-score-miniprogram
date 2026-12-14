Component({
  properties: {
    score: {
      type: Number,
      value: 0,
    },
    maxScore: {
      type: Number,
      value: 100,
    },
    label: {
      type: String,
      value: '等待录入',
    },
    subLabel: {
      type: String,
      value: '0/7 项',
    },
    tone: {
      type: String,
      value: 'muted', // excellent | good | pass | fail | muted
    },
  },

  observers: {
    'score, maxScore, tone': function (score: number, maxScore: number, tone: string) {
      const safeScore = Number.isFinite(score) ? Math.max(0, score) : 0;
      const safeMax = Number.isFinite(maxScore) && maxScore > 0 ? maxScore : 100;
      const pct = Math.max(0, Math.min(100, (safeScore / safeMax) * 100));
      const colorMap: Record<string, string> = {
        excellent: '#059669',
        good: '#0284C7',
        pass: '#D97706',
        fail: '#DC2626',
        muted: '#10B981',
      };
      const ringColor = colorMap[tone] ?? '#10B981';
      this.setData({
        scoreDisplay: safeScore.toFixed(1),
        ringStyle: `background: conic-gradient(${ringColor} ${pct}%, #E8EEF2 ${pct}% 100%);`,
      });
    },
  },

  data: {
    scoreDisplay: '0.0',
    ringStyle: 'background: conic-gradient(#10B981 0%, #E8EEF2 0% 100%);',
  },
});
