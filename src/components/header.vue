<template>
  <el-menu
    :router="true"
    :default-active="activeIndex"
    class="el-menu-demo"
    mode="horizontal"
    :ellipsis="false"
    @select="handleSelect"
  >
    <el-menu-item index="/right/hello">
      <div class="menu-logo">
        <div class="logo">
          <div class="text">KV-IOT</div>
        </div>
      </div>
    </el-menu-item>
    <div class="flex-grow" />
    <el-menu-item><a href="https://github.com/kissvivi/kv-iot">GitHub</a></el-menu-item>
    <el-sub-menu index="2">
      <template #title>我的</template>
      <el-menu-item index="/">退出</el-menu-item>
      <!-- <el-menu-item index="2-2">item two</el-menu-item>
      <el-menu-item index="2-3">item three</el-menu-item>
      <el-sub-menu index="2-4">
        <template #title>item four</template>
        <el-menu-item index="2-4-1">item one</el-menu-item>
        <el-menu-item index="2-4-2">item two</el-menu-item>
        <el-menu-item index="2-4-3">item three</el-menu-item>
      </el-sub-menu>-->
    </el-sub-menu> 
  </el-menu>
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const activeIndex = ref('1')
const handleSelect = (key: string, keyPath: string[]) => {
  console.log(key, keyPath)
}
</script>

<style>
.flex-grow {
  flex-grow: 1;
}

.menu-logo {
  display: flex;
  align-items: center;
}

.menu-logo .logo {
  width: 40px;
  height: 40px;
  margin-right: 10px;
}

.text {
  position: absolute;
  /* top: 50%; */
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 18px;
  font-weight: bold;
  color: #5DBB9D;
  animation: slide-in 3s linear infinite;
}

@keyframes slide-in {
  0% { transform: translateX(-100%); opacity: 0; }
  50% { opacity: 1; }
  100% { transform: translateX(100%); opacity: 0; }
}
</style>
