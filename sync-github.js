// Only the encrypted envelope crosses this boundary. No credentials in URLs or storage.
window.BoxGithub = (() => {
  'use strict';
  const files = new Map([
    ['box','box-v1.enc'], ['inventory','inventory-v2.enc'], ['candy','candy-v2.enc'],
    ['friendship','friendship-v2.enc'], ['cooking','cooking-v2.enc'],
    ['fieldbook','fieldbook-v1.enc'], ['progress','progress-v1.enc'], ['ratings','ratings-v1.enc']
  ]);
  const resources = new Map([...files].map(([key,path])=>[path,key]));
  const limit = 4100000;
  const isSha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
  const validVersion = value => value === 0 || isSha(value);

  function envelope(data, size) {
    if (typeof data !== 'string') throw Error('invalid');
    if (data.length > limit) throw Error('tooLarge');
    if (!/^[A-Za-z0-9_-]+$/.test(data) || data.length % 4 === 1 ||
        (size !== undefined && data.length !== size)) throw Error('invalid');
    return data;
  }

  async function json(response) {
    try { return await response.json(); }
    catch { throw Error('invalid'); }
  }

  const emptyIndex = ()=>({versions:Object.fromEntries([...files.keys()].map(key=>[key,0])),sizes:{}});
  function indexTree(result) {
    if (!isSha(result?.sha) || !Array.isArray(result.tree) || result.truncated !== false) throw Error('invalid');
    const {versions,sizes} = emptyIndex();
    for (const entry of result.tree) {
      const key = resources.get(entry?.path);
      if (!key) continue;
      if (versions[key] || entry.type !== 'blob' || !['100644','100755'].includes(entry.mode) ||
          !isSha(entry.sha)) throw Error('invalid');
      // GitHub's Git Tree schema makes size optional. The raw envelope
      // and Content-Length still have their own limits for every blob.
      if (entry.size !== undefined) {
        if (!Number.isSafeInteger(entry.size) || entry.size < 1) throw Error('invalid');
        if (entry.size > limit) throw Error('tooLarge');
      }
      versions[key] = entry.sha;
      sizes[key] = entry.size;
    }
    return {versions, sizes};
  }

  function connection(options) {
    const resource = options?.resource ?? 'box';
    const filename = files.get(resource);
    if (!filename) throw Error('invalid');
    const repo = options?.repo, token = options?.token;
    if (typeof repo !== 'string' || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/.test(repo) ||
        repo.split('/')[0].includes('--') || /(?:\/\.+|\.git)$/i.test(repo)) throw Error('invalid');
    if (repo.toLowerCase() === 'coopjiang/my-sleep-dex') throw Error('private');
    if (typeof token !== 'string' || !/^github_pat_[A-Za-z0-9_]+$/.test(token)) throw Error('auth');

    const api = 'https://api.github.com/repos/' + repo;
    const contents = '/contents/' + filename;
    let repositoryId, branch;

    async function request(path, accept = 'application/vnd.github+json', body, method = body ? 'PUT' : 'GET') {
      const url = api + path;
      const headers = {Accept:accept, Authorization:'Bearer ' + token, 'X-GitHub-Api-Version':'2022-11-28'};
      const init = {
        method, headers, mode:'cors', credentials:'omit',
        redirect:'error', referrer:'', referrerPolicy:'no-referrer', cache:'no-store',
        signal:globalThis.AbortSignal?.timeout?.(30000)
      };
      if (body) {
        headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      let response;
      try { response = await fetch(url, init); }
      catch { throw Error('offline'); }
      const status = response?.status;
      if (!status) throw Error('offline');
      if (response.redirected || (response.url && response.url !== url) ||
          (status >= 300 && status < 400)) throw Error('private');
      if (status === 429 || (status === 403 &&
          (response.headers?.get?.('x-ratelimit-remaining') === '0' || response.headers?.get?.('retry-after')))) throw Error('rate');
      if (status === 401 || status === 403 || (status === 404 && !path)) throw Error('auth');
      if (status === 404 && path === contents && !body) return null;
      if (status === 404) throw Error('missing');
      if (status === 409 && path.startsWith('/git/trees/')) return null;
      if (status === 413) throw Error('tooLarge');
      if (body && [409,412,422].includes(status)) throw Error('conflict');
      if (status === 408 || status >= 500) throw Error('offline');
      if (!response.ok) throw Error('invalid');
      return response;
    }

    // Check the canonical name and current access before each round and write.
    async function checkRepository() {
      const info = await json(await request(''));
      if (typeof info?.full_name !== 'string' || info.full_name.toLowerCase() !== repo.toLowerCase() ||
          info.private !== true || (info.visibility !== undefined && info.visibility !== 'private') ||
          info.permissions?.push !== true || info.archived || info.disabled ||
          (repositoryId !== undefined && repositoryId !== info.id) ||
          (branch !== undefined && branch !== info.default_branch)) throw Error('private');
      repositoryId = info.id;
      return info;
    }

    async function blob(version) {
      const raw = await request('/git/blobs/' + version, 'application/vnd.github.raw+json');
      if (Number(raw.headers?.get?.('content-length')) > limit) throw Error('tooLarge');
      try { return await raw.text(); }
      catch { throw Error('offline'); }
    }

    // Only the Box uses the previously acknowledged blob as a merge base.
    async function readBase(version) {
      if (filename !== 'box-v1.enc' || !isSha(version)) throw Error('invalid');
      await checkRepository();
      return envelope(await blob(version));
    }

    async function read(knownVersion) {
      if (knownVersion != null && !validVersion(knownVersion)) throw Error('invalid');
      await checkRepository();
      const response = await request(contents, 'application/vnd.github.object+json');
      if (!response) return {version:0};
      const file = await json(response);
      if (file?.type !== 'file' || file.path !== filename || file.target || file.submodule_git_url ||
          !isSha(file.sha) || !Number.isSafeInteger(file.size) || file.size < 1) throw Error('invalid');
      if (file.size > limit) throw Error('tooLarge');
      if (file.sha === knownVersion) return null;
      let data;
      if (file.encoding === 'base64' && typeof file.content === 'string' && file.content) {
        try { data = atob(file.content); }
        catch { throw Error('invalid'); }
      } else {
        // GitHub omits inline contents above 1 MB. Pin the raw read to the exact
        // blob so a concurrent update cannot mix the old SHA with newer bytes.
        data = await blob(file.sha);
      }
      return {version:file.sha, data:envelope(data, file.size)};
    }

    async function put(key, version, data, beforeSend) {
      if (!files.has(key) || key === 'fieldbook' || !validVersion(version)) throw Error('invalid');
      const message = key === 'box' ? 'Sync encrypted Box' : 'Sync encrypted ' + key;
      const body = {message, content:btoa(envelope(data))};
      if (branch) body.branch = branch;
      // Omitting sha asks GitHub to create a new file and fails if it exists.
      if (version !== 0) body.sha = version;
      await checkRepository();
      if (beforeSend) await beforeSend();
      const result = await json(await request('/contents/' + files.get(key), undefined, body));
      if (!isSha(result?.content?.sha)) throw Error('invalid');
      return result.content.sha;
    }

    async function session() {
      const info = await checkRepository();
      // Hosts without branch metadata can only use the single-file client.
      if (info.default_branch === undefined) return null;
      branch = info.default_branch;
      if (typeof branch !== 'string' || branch.includes('..') || branch.split('/').some(part=>!part || part==='.')) {
        throw Error('invalid');
      }
      const response = await request('/git/trees/' + encodeURIComponent(branch));
      // A repository with no commit yet must first create one via the Contents API.
      if (!response && info.size !== 0) throw Error('missing');
      const tree = response ? await json(response) : null;
      const {versions,sizes} = response ? indexTree(tree) : emptyIndex();
      const refPath = '/heads/' + branch.split('/').map(encodeURIComponent).join('/');
      async function read(key, knownVersion) {
        if (!files.has(key) || (knownVersion != null && !validVersion(knownVersion))) throw Error('invalid');
        const version = versions[key];
        if (!version) return {version:0};
        if (version === knownVersion) return null;
        return {version,data:envelope(await blob(version), sizes[key])};
      }
      async function readBase(version) {
        if (!isSha(version)) throw Error('invalid');
        return envelope(await blob(version));
      }
      async function write(key, version, data, beforeSend) {
        if (!files.has(key) || !validVersion(version)) throw Error('invalid');
        if (version !== versions[key]) throw Error('conflict');
        const next = await put(key,version,data,beforeSend);
        versions[key] = next;
        sizes[key] = data.length;
        return next;
      }
      async function writeMany(changes, beforeSend) {
        if (!changes || typeof changes!=='object' || Array.isArray(changes)) throw Error('invalid');
        const rows = Object.entries(changes);
        if (!rows.length) throw Error('invalid');
        if (rows.length===1) {
          const [[key,data]] = rows;
          await write(key,versions[key],data,beforeSend);
          return {...versions};
        }
        if (!tree) throw Error('missing');
        const edits = rows.map(([key,data])=>{
          if (!files.has(key) || key==='fieldbook') throw Error('invalid');
          return {path:files.get(key),mode:'100644',type:'blob',content:envelope(data)};
        });
        // Bind the candidate commit to the tree we read. A concurrent change
        // either fails this check, or makes the final ref move non-fast-forward.
        await checkRepository();
        const ref = await json(await request('/git/ref'+refPath));
        const head = ref?.object?.sha;
        if (ref?.object?.type!=='commit' || !isSha(head)) throw Error('invalid');
        const parent = await json(await request('/git/commits/'+head));
        if (parent?.sha!==head || !isSha(parent.tree?.sha)) throw Error('invalid');
        // A branch lookup can return the resolved commit SHA in the tree
        // response. Match either ID against this head, then use the actual
        // root tree for base_tree and the commit for the new parent.
        const baseTree = parent.tree.sha;
        if (tree.sha!==head && tree.sha!==baseTree) throw Error('conflict');
        if (beforeSend) await beforeSend();
        const result = await json(await request('/git/trees',undefined,{base_tree:baseTree,tree:edits},'POST'));
        // A create response can be truncated. Only accept the complete,
        // immutable candidate tree before trying to publish its commit.
        if (!isSha(result?.sha)) throw Error('invalid');
        const candidate = result.truncated===true ? await json(await request('/git/trees/'+result.sha)) : result;
        if (candidate?.sha!==result.sha) throw Error('invalid');
        const next = indexTree(candidate);
        for (const [key,data] of rows) {
          if (!next.versions[key] || (next.sizes[key]!==undefined && next.sizes[key]!==data.length)) throw Error('invalid');
        }
        const commit = await json(await request('/git/commits',undefined,{
          message:'Sync encrypted data',tree:result.sha,parents:[head]
        },'POST'));
        if (!isSha(commit?.sha)) throw Error('invalid');
        if (beforeSend) await beforeSend();
        const published = await json(await request('/git/refs'+refPath,undefined,{sha:commit.sha,force:false},'PATCH'));
        if (published?.object?.type!=='commit' || published.object.sha!==commit.sha) throw Error('invalid');
        for (const [key,data] of rows) {
          versions[key] = next.versions[key];
          sizes[key] = data.length;
        }
        return {...versions};
      }
      return Object.freeze({empty:!tree,get versions(){return {...versions}},read,readBase,write,writeMany});
    }

    return {read,readBase,write:(...args)=>put(resource,...args),session};
  }
  function BoxGithub(options) {
    const {read,readBase,write} = connection(options);
    return Object.freeze({read,readBase,write});
  }
  BoxGithub.session = async options=>connection(options).session();
  return BoxGithub;
})();
