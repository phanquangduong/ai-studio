/** Xuất JSON Schema để AI agent / editor biết định dạng project.json. */
import { writeFileSync } from 'node:fs'
import { z } from 'zod'
import { projectSchema } from '../src/schema'

writeFileSync('docs/project.schema.json', JSON.stringify(z.toJSONSchema(projectSchema, { io: 'input' }), null, 2))
console.log('docs/project.schema.json')
