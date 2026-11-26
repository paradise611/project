# 灵犀 Expo 原生端

同一套后端 API 的原生 Android/iOS 客户端，补足 PWA 在局域网 HTTP 下的语音限制，并使用系统通知。

## 运行

```powershell
cd mobile
npm install
npx expo prebuild
npx expo run:android
```

需要 JDK 17 + Android Studio/SDK。连接页填写服务端地址：

- Android 模拟器：`http://10.0.2.2:8000`
- 真机：`http://<电脑局域网IP>:8000`（同一 Wi-Fi）

## 已实现

- 原生语音识别（`expo-speech-recognition`）
- 语音播报（`expo-speech`）
- 拨号 / 短信（`Linking` + `expo-sms`）
- 提醒的本地系统通知（`expo-notifications`）
- 助手 / 订单 / 提醒 / 我的四个页面
- 意图理解结果展示（点击“理解：…”查看轨迹）
- 字号调节、语音开关、服务端切换

## 打包 APK

```powershell
cd android
.\gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

或云端构建：

```powershell
npm i -g eas-cli
eas login
eas build -p android --profile preview
```

## 说明

- 界面中的外卖为沙箱订单，模拟支付，不扣款；
- 电话/短信最后一步由系统应用完成；
- 通知权限被拒绝时，提醒仍保存在服务端，但不会弹系统通知；
- 原生语音识别需要开发版/正式包，Expo Go 不支持该模块。
