/**
 * 从 jeminw 工作流模板导出 jdoc 交互画布数据。
 *
 * 用法：
 *   node scripts/export-flow-templates.mjs
 *   node scripts/export-flow-templates.mjs --jeminw G:/jeminw --out static/data/flow-templates.json
 *
 * 数据源：
 *   <jeminw>/src/flow/utils/templates.js
 *   <jeminw>/src/flow/utils/nodeTypes.js
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const jdocRoot = path.resolve(__dirname, '..')

function parseArg(name, fallback) {
  const index = process.argv.indexOf(name)
  return index !== -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback
}

const jeminwRoot = path.resolve(parseArg('--jeminw', 'G:/jeminw'))
const outFile = path.resolve(jdocRoot, parseArg('--out', 'static/data/flow-templates.json'))

const templatesUrl = pathToFileURL(path.join(jeminwRoot, 'src/flow/utils/templates.js')).href
const nodeTypesUrl = pathToFileURL(path.join(jeminwRoot, 'src/flow/utils/nodeTypes.js')).href

const [{ TEMPLATES, TEMPLATE_GROUPS }, { NODE_TYPES }] = await Promise.all([
  import(templatesUrl),
  import(nodeTypesUrl),
])

function serializableParam(param) {
  if (!param || typeof param !== 'object') return null
  const next = {
    key: param.key,
    label: param.label,
    type: param.type,
    default: param.default,
  }

  for (const key of ['min', 'max', 'step', 'accept', 'hint']) {
    if (param[key] !== undefined && param[key] !== null && typeof param[key] !== 'function') {
      next[key] = param[key]
    }
  }

  if (Array.isArray(param.options)) {
    next.options = param.options.map((option) => {
      if (typeof option === 'string') return { value: option, label: option }
      return { value: option.value, label: option.label ?? option.value }
    })
  }

  return next
}

function serializeNodeType(type, def) {
  return {
    type,
    label: def.label || type,
    icon: def.icon || 'workflow',
    category: def.category || '',
    section: def.section || '',
    desc: def.desc || '',
    inputs: Array.isArray(def.inputs) ? def.inputs.map((port) => ({ ...port })) : [],
    outputs: Array.isArray(def.outputs) ? def.outputs.map((port) => ({ ...port })) : [],
    params: Array.isArray(def.params) ? def.params.map(serializableParam).filter(Boolean) : [],
  }
}

const nodeTypes = Object.fromEntries(
  Object.entries(NODE_TYPES).map(([type, def]) => [type, serializeNodeType(type, def)]),
)

const templates = TEMPLATES.map((template) => ({
  key: template.key,
  label: template.label,
  icon: template.icon || 'workflow',
  desc: template.desc || '',
  group: template.group || 'image',
  nodes: template.nodes.map((node, index) => ({
    id: `n${index}`,
    type: node.type,
    x: Number(node.pos?.x) || 0,
    y: Number(node.pos?.y) || 0,
    params: node.params || {},
  })),
  edges: template.edges.map((edge, index) => ({
    id: `e${index}`,
    from: `n${edge[0]}`,
    fromPort: edge[1],
    to: `n${edge[2]}`,
    toPort: edge[3],
  })),
}))

const payload = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  source: {
    jeminwRoot,
    templates: 'src/flow/utils/templates.js',
    nodeTypes: 'src/flow/utils/nodeTypes.js',
  },
  groups: TEMPLATE_GROUPS,
  nodeTypes,
  templates,
}

await mkdir(path.dirname(outFile), { recursive: true })
await writeFile(outFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')

console.log(`导出 ${templates.length} 个模板、${Object.keys(nodeTypes).length} 个节点类型`)
console.log(outFile)
