// 測試固定在台灣時區跑，與手機設在台灣的使用者相同；程式本身跟隨手機時區。
module.exports = () => {
  process.env.TZ = 'Asia/Taipei';
};
