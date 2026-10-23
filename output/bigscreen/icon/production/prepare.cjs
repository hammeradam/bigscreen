const sharp = require('/Users/hammeradam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const fs = require('node:fs');
const path = require('node:path');
const dir = __dirname;
async function main() {
  const source = process.argv[2];
  if (!source) throw Error('Provide transparent emblem PNG path');
  const trimmed = await sharp(source).trim({threshold: 12}).png().toBuffer();
  const bg = {r:8,g:14,b:20,alpha:1};
  const emblem = await sharp(trimmed).resize({width:800,height:600,fit:'inside'}).toBuffer();
  const logo = await sharp({create:{width:1920,height:1080,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:emblem,gravity:'centre'}]).raw().toBuffer({resolveWithObject:true});
  // Reduce imperceptible fine-grain RGB variation to meet Samsung's byte budget,
  // retaining full RGBA truecolor and continuous edge alpha (no palette encoding).
  for(let i=0;i<logo.data.length;i+=4) for(let c=0;c<3;c++) logo.data[i+c]=Math.min(255,Math.round(logo.data[i+c]/8)*8);
  await sharp(logo.data,{raw:logo.info}).withMetadata({density:72}).png({compressionLevel:9,palette:false}).toFile(path.join(dir,'bigscreen-v2-logo-1920x1080.png'));
  await sharp({create:{width:1920,height:1080,channels:3,background:bg}}).withMetadata({density:72}).png({compressionLevel:9}).toFile(path.join(dir,'bigscreen-v2-background-1920x1080.png'));
  const small = await sharp(trimmed).resize({width:400,height:300,fit:'inside'}).toBuffer();
  await sharp({create:{width:512,height:423,channels:3,background:bg}}).composite([{input:small,gravity:'centre'}]).removeAlpha().withMetadata({density:72}).png({compressionLevel:9}).toFile(path.join(dir,'bigscreen-v2-icon-512x423.png'));
  const composite = await sharp(path.join(dir,'bigscreen-v2-background-1920x1080.png')).composite([{input:path.join(dir,'bigscreen-v2-logo-1920x1080.png')}]).png().toBuffer();
  await sharp(composite).resize(960,540).png().toFile(path.join(dir,'preview.png'));
  const report=[];
  for(const name of ['bigscreen-v2-logo-1920x1080.png','bigscreen-v2-background-1920x1080.png','bigscreen-v2-icon-512x423.png']) {
    const file=path.join(dir,name), m=await sharp(file).metadata(), bytes=fs.statSync(file).size;
    if(bytes>=300000) throw Error(`${name} exceeds conservative 300,000 byte limit: ${bytes}`);
    report.push({file:name,width:m.width,height:m.height,channels:m.channels,hasAlpha:m.hasAlpha,density:m.density,bytes});
  }
  fs.writeFileSync(path.join(dir,'validation.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
main().catch(e=>{console.error(e);process.exit(1)});
