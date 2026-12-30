import fs from 'fs';

// eslint-disable-next-line import/order
import { STATIC_DIR, UPLOAD_DIR } from '../constant';

export function handleStaticDir() {
  const isExist = fs.existsSync(STATIC_DIR);
  if (!isExist) {
    fs.mkdirSync(STATIC_DIR);
  }
}

export function handleUploadDir() {
  const isExist = fs.existsSync(UPLOAD_DIR);
  if (!isExist) {
    fs.mkdirSync(UPLOAD_DIR);
  }
}

handleUploadDir(); // 处理文件上传目录(src/upload)
handleStaticDir(); // 处理静态文件目录(src/public)
