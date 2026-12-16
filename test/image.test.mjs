import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

// .dockerignore excludes everything by default, so a module missing from it breaks the image build.
test('every module the server imports reaches the Docker image',async()=>{
  const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8')
  const [dockerfile,ignore,server]=await Promise.all([read('Dockerfile'),read('.dockerignore'),read('server.mjs')])
  const copied=dockerfile.match(/^COPY .*$/m)[0], allowed=ignore.split('\n')
  const modules=['server.mjs',...[...server.matchAll(/from '\.\/([\w.-]+\.mjs)'/g)].map(m=>m[1])]
  assert.ok(modules.includes('meshtastic.mjs'))
  for(const name of modules){
    assert.ok(copied.split(' ').includes(name),name+' is not copied in the Dockerfile')
    assert.ok(allowed.includes('!'+name),name+' is excluded by .dockerignore')
  }
})
