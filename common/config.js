// 全局配置
// 1) CLOUD_ENV：微信公众平台 → 云开发 → 环境设置 → 环境 ID（留空则使用默认环境）
export const CLOUD_ENV = 'enormous-whitefish-d2cw58cfd0f46'

// 会务业务云函数名。与 cloudfunctions 下的目录名保持一致。
export const CLOUD_FUNCTION = 'huiwu-api'

// 会议资料：文件在云存储中的目录前缀
export const MATERIAL_DIR = 'materials/'

// 当前选中会议在本地缓存中的 key（只存会议 id，数据始终以云端为准）
export const CURRENT_CONF_KEY = 'hw_current_conf'
// 议程页点场次跳到资料页时传的筛选 key
export const MATERIAL_FILTER_KEY = 'material_agenda_filter'

// 签到码刷新间隔预设（秒），也允许自定义，范围与云函数 MIN_REFRESH/MAX_REFRESH 一致
export const REFRESH_PRESETS = [15, 30, 60, 120]
export const MIN_REFRESH = 10
export const MAX_REFRESH = 600

// 角色显示名
export const ROLE_LABEL = { owner: '主办者', admin: '管理员', participant: '参与者' }
