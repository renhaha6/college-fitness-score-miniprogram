import { APP_CONFIG } from '../../services/appConfig';

export interface PosterItemSummary {
  name: string;
  standardScore: number;
  bonusScore: number;
  weightPercent: number;
  contribution: number;
  categoryLabel?: string;
  tested: boolean;
}

export interface PosterPayload {
  demographicLabel: string;
  isComplete: boolean;
  totalScore: number;
  standardScore: number;
  bonusScore: number;
  gradeLabel: string;
  gradeTone: string;
  items: PosterItemSummary[];
}

interface MinimalCanvas2DContext {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: string;
  scale(x: number, y: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
  fillText(text: string, x: number, y: number): void;
  drawImage(image: unknown, dx: number, dy: number, dWidth: number, dHeight: number): void;
}

function drawRoundedRect(
  ctx: MinimalCanvas2DContext,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

Component({
  properties: {
    visible: {
      type: Boolean,
      value: false,
    },
    payload: {
      type: Object,
      value: {},
    },
  },

  observers: {
    'visible, payload': function (visible: boolean, payload: PosterPayload | null) {
      if (visible && payload && Array.isArray(payload.items)) {
        this.setData({ imagePath: '', generating: true, errorMsg: '' }, () => {
          setTimeout(() => {
            this.renderPoster(payload);
          }, 80);
        });
      }
    },
  },

  data: {
    imagePath: '',
    generating: false,
    errorMsg: '',
  },

  methods: {
    onClose() {
      this.triggerEvent('close');
    },

    noop() {
      // 阻止点击卡片内部触发遮罩关闭
    },

    renderPoster(payload: PosterPayload) {
      const query = this.createSelectorQuery();
      query
        .select('#sharePosterCanvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          const nodeInfo = res?.[0];
          if (!nodeInfo || !nodeInfo.node) {
            this.setData({
              generating: false,
              errorMsg: '海报画布初始化失败，请重试',
            });
            return;
          }

          const canvas = nodeInfo.node as WechatMiniprogram.Canvas;
          const ctx = canvas.getContext('2d') as unknown as MinimalCanvas2DContext;
          const width = 680;
          const height = 1020;
          const dpr = 2;

          canvas.width = width * dpr;
          canvas.height = height * dpr;
          ctx.scale(dpr, dpr);

          // 1. 画布浅灰运动风背景
          ctx.fillStyle = '#F5F7F8';
          ctx.fillRect(0, 0, width, height);

          // 2. 主白色圆角卡片
          drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 32);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = '#E5EAEE';
          ctx.lineWidth = 2;
          ctx.stroke();

          // 3. 顶部运动绿主视觉条带
          drawRoundedRect(ctx, 52, 52, width - 104, 240, 24);
          ctx.fillStyle = '#059669';
          ctx.fill();

          // 顶部小程序名称 & 人群
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.font = '600 24px sans-serif';
          ctx.fillText(APP_CONFIG.brandName, 80, 96);

          ctx.fillStyle = 'rgba(255,255,255,0.78)';
          ctx.font = '500 22px sans-serif';
          ctx.fillText(
            `${payload.demographicLabel} · ${payload.isComplete ? '完整成绩单' : '已测项目进度'}`,
            80,
            130
          );

          // 超大号总分展示
          ctx.textAlign = 'left';
          ctx.fillStyle = '#FFFFFF';
          const scoreStr = payload.totalScore.toFixed(1);
          ctx.font = scoreStr.length >= 5 ? 'bold 78px sans-serif' : 'bold 88px sans-serif';
          ctx.fillText(scoreStr, 78, 230);

          // 等级徽章（右对齐定位 + 居中文字，避免高分 100+ 或长文案溢出重叠）
          const badgeW = payload.gradeLabel.length >= 4 ? 196 : 156;
          const badgeH = 54;
          const badgeX = width - 80 - badgeW;
          const badgeY = 174;
          drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 27);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font =
            payload.gradeLabel.length >= 5 ? 'bold 24px sans-serif' : 'bold 28px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(payload.gradeLabel, badgeX + badgeW / 2, badgeY + 37);
          ctx.textAlign = 'left';

          // 标准分 & 附加分摘要
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.font = '500 22px sans-serif';
          ctx.fillText(
            `标准分 ${payload.standardScore.toFixed(1)}  |  附加分 +${payload.bonusScore}`,
            80,
            272
          );

          // 4. 各项目成绩条形可视化（严禁打印具体身高体重隐私数值）
          ctx.fillStyle = '#111827';
          ctx.font = 'bold 28px sans-serif';
          ctx.fillText('各项目得分明细', 56, 344);

          ctx.fillStyle = '#6B7280';
          ctx.font = '400 21px sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText('已隐去身高、体重等个人敏感数据', width - 56, 342);
          ctx.textAlign = 'left';

          let rowY = 382;
          const rowGap = 72;
          const barX = 56;
          const barW = width - 112;

          for (const item of payload.items) {
            ctx.fillStyle = '#1F2937';
            ctx.font = '600 24px sans-serif';
            const titleText =
              item.categoryLabel && item.tested
                ? `${item.name}（${item.categoryLabel}）`
                : item.name;
            ctx.fillText(titleText, barX, rowY);

            const scoreLabel = item.tested
              ? `${item.standardScore}分${item.bonusScore > 0 ? ` +${item.bonusScore}` : ''}  · 贡献 ${item.contribution.toFixed(1)}`
              : '未测试';
            ctx.fillStyle = item.tested ? '#059669' : '#9CA3AF';
            ctx.font = '600 22px sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(scoreLabel, barX + barW, rowY);
            ctx.textAlign = 'left';

            // 进度轨道
            drawRoundedRect(ctx, barX, rowY + 14, barW, 14, 7);
            ctx.fillStyle = '#EDF1F4';
            ctx.fill();

            if (item.tested) {
              const fillRatio = Math.max(0.03, Math.min(1, item.standardScore / 100));
              drawRoundedRect(ctx, barX, rowY + 14, barW * fillRatio, 14, 7);
              ctx.fillStyle =
                item.standardScore >= 90
                  ? '#059669'
                  : item.standardScore >= 80
                    ? '#0284C7'
                    : item.standardScore >= 60
                      ? '#D97706'
                      : '#DC2626';
              ctx.fill();
            }

            rowY += rowGap;
          }

          // 5. 底部品牌与免责说明（仅具备正式小程序码资源后绘制小程序码）
          ctx.strokeStyle = '#EEF2F6';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(56, 892);
          ctx.lineTo(width - 56, 892);
          ctx.stroke();

          ctx.fillStyle = '#111827';
          ctx.font = 'bold 24px sans-serif';
          ctx.fillText(APP_CONFIG.brandName, 56, 932);

          ctx.fillStyle = '#6B7280';
          ctx.font = '400 20px sans-serif';
          ctx.fillText(APP_CONFIG.slogan, 56, 962);

          ctx.fillStyle = '#9CA3AF';
          ctx.font = '400 18px sans-serif';
          ctx.fillText('依据《国家学生体质健康标准（2014年修订）》测算，仅供参考', 56, 988);

          const exportPoster = () => {
            wx.canvasToTempFilePath(
              {
                canvas,
                fileType: 'png',
                quality: 1,
                success: (fileRes) => {
                  this.setData({
                    imagePath: fileRes.tempFilePath,
                    generating: false,
                  });
                },
                fail: () => {
                  this.setData({
                    generating: false,
                    errorMsg: '海报导出失败，请稍后重试',
                  });
                },
              },
              this
            );
          };

          // 若已完成正式发布并配置了官方小程序码图片，则按需绘制在右下角；否则直接导出
          if (
            APP_CONFIG.sharePoster.enableMiniProgramCode &&
            APP_CONFIG.sharePoster.miniProgramCodeAssetPath
          ) {
            const qrImg = canvas.createImage();
            qrImg.onload = () => {
              ctx.drawImage(qrImg, width - 144, 902, 88, 88);
              exportPoster();
            };
            qrImg.onerror = () => {
              exportPoster();
            };
            qrImg.src = APP_CONFIG.sharePoster.miniProgramCodeAssetPath;
          } else {
            exportPoster();
          }
        });
    },

    onSaveToAlbum() {
      const { imagePath } = this.data;
      if (!imagePath) {
        return;
      }
      wx.saveImageToPhotosAlbum({
        filePath: imagePath,
        success: () => {
          wx.showToast({ title: '已保存到相册', icon: 'success' });
        },
        fail: (err) => {
          if (err.errMsg && /auth\s*den|authorize/i.test(err.errMsg)) {
            wx.showModal({
              title: '需要相册写入权限',
              content: '保存成绩海报仅需「保存到相册」权限，不会读取您的其他照片。是否前往开启？',
              confirmText: '去设置',
              success: (modalRes) => {
                if (modalRes.confirm) {
                  wx.openSetting();
                }
              },
            });
          } else {
            wx.showToast({ title: '保存未完成', icon: 'none' });
          }
        },
      });
    },
  },
});
