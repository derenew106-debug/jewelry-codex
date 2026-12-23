import type { Transition, Variants } from "motion/react";

/**
 * 珠寶鑑定法典統一物理動畫參數（基於 motiondivision/motion，參照 motion-primitives 精品手感調校）
 * - 俐落高阻尼彈簧：反應迅速、收斂絲滑、絕無廉價晃動感
 * - 搭配全站 <MotionConfig reducedMotion="user"> 自動尊重無障礙設定
 */

/** 主關卡／頁面過場彈簧（快速俐落、零回彈抖動） */
export const QUEST_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 34,
  mass: 0.78,
};

/** 液態跟隨膠囊、進度條與微元素彈簧 */
export const PILL_SPRING: Transition = {
  type: "spring",
  stiffness: 430,
  damping: 34,
  mass: 0.68,
};

/** 折疊面板平滑高度展開曲線（easeOutQuint） */
export const ACCORDION_TRANSITION: Transition = {
  duration: 0.24,
  ease: [0.22, 1, 0.36, 1],
};

/** 輕量淡入淡出／快速離場曲線 */
export const FAST_EXIT_TRANSITION: Transition = {
  duration: 0.13,
  ease: [0.4, 0, 1, 1],
};

/** 方向感知水平滑動轉場（dir >= 0 前進由右滑入；dir < 0 返回由左滑入，幅度精準不撐寬手機視窗） */
export const stageSlideVariants: Variants = {
  enter: (dir: number) => ({
    x: dir >= 0 ? 22 : -22,
    opacity: 0,
    scale: 0.994,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    transition: QUEST_SPRING,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? -18 : 18,
    opacity: 0,
    scale: 0.994,
    transition: FAST_EXIT_TRANSITION,
  }),
};

/** 折疊區平滑展開／收合 Variants */
export const accordionVariants: Variants = {
  collapsed: {
    height: 0,
    opacity: 0,
    transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
  },
  expanded: {
    height: "auto",
    opacity: 1,
    transition: ACCORDION_TRANSITION,
  },
};
