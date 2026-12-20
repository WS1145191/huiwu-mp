<template>
  <view class="qr-wrap" :style="{ width: size + 'rpx', height: size + 'rpx' }">
    <!-- 纯 view 渲染：每个深色连续段是一个绝对定位的色块，不使用任何原生 canvas，避免画布图层叠影/残影/导出失败 -->
    <view
      v-for="(run, i) in runs"
      :key="i"
      class="qr-run"
      :style="{ left: run.x + 'rpx', top: run.y + 'rpx', width: run.w + 'rpx', height: run.h + 'rpx', backgroundColor: color }"
    ></view>
  </view>
</template>

<script>
// 纯前端二维码（view 色块渲染），不依赖任何第三方包，也不依赖 canvas 原生组件。
// 做法：用自研编码器算出模块矩阵，逐行把相邻的深色模块合并成一段，每段渲染成一个绝对定位的 view。
// 33×33 的码通常只有 200 多个色块，刷新时只更新这些节点的位置，不会出现画布残影、叠影、导出失败等问题。
// 坐标单位是 rpx，随容器尺寸等比缩放；四周保留 2 个模块的静区。
import { encodeQR } from '../common/qr.js'

const QUIET = 2

function round2(v) {
  return Math.round(v * 100) / 100
}

export default {
  name: 'QrCode',
  props: {
    text: { type: String, default: '' },
    // 二维码边长，单位 rpx。模板里用静态字符串 px="440" 传入，这里同时兼容数字/字符串
    px: { type: [Number, String], default: 420 },
    color: { type: String, default: '#12284C' }
  },
  data() {
    return { size: this.toSize(this.px) }
  },
  computed: {
    runs() {
      if (!this.text) return []
      let matrix
      try {
        matrix = encodeQR(this.text).modules
      } catch (e) {
        console.error('二维码生成失败', e)
        return []
      }
      const n = matrix.length
      const total = n + QUIET * 2
      const cell = this.toSize(this.size) / total
      // 色块之间轻微重叠 0.12rpx，避免相邻行/列在非整数像素缩放下出现发丝白缝
      const grow = 0.12
      const list = []
      for (let r = 0; r < n; r++) {
        let c = 0
        while (c < n) {
          if (!matrix[r][c]) {
            c++
            continue
          }
          let end = c
          while (end + 1 < n && matrix[r][end + 1]) end++
          list.push({
            x: round2((c + QUIET) * cell),
            y: round2((r + QUIET) * cell),
            w: round2((end - c + 1) * cell + grow),
            h: round2(cell + grow)
          })
          c = end + 1
        }
      }
      return list
    }
  },
  watch: {
    px(val) {
      this.size = this.toSize(val)
    }
  },
  methods: {
    toSize(v) {
      const n = Number(v)
      return n > 0 ? n : 420
    }
  }
}
</script>

<style scoped>
.qr-wrap {
  position: relative;
  background: #FFFFFF;
  overflow: hidden;
  flex-shrink: 0;
}
.qr-run {
  position: absolute;
  display: block;
}
</style>
