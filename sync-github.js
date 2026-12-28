// Only the encrypted envelope crosses this boundary. No credentials in URLs or storage.
window.BoxGithub = (() => {
  'use strict';
  const files = new Map([['box','box-v1.enc'], ['fieldbook','fieldbook-v1.enc'], ['progress','progress-v1.enc'], ['ratings','ratings-v1.enc']]);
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

  return function BoxGithub(options) {
    const filename = files.get(options?.resource ?? 'box');
    if (!filename) throw Error('invalid');
    const repo = options?.repo, token = options?.token;
    if (typeof repo !== 'string' || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/.test(repo) ||
        repo.split('/')[0].includes('--') || /(?:\/\.+|\.git)$/i.test(repo)) throw Error('invalid');
    if (repo.toLowerCase() === 'coopjiang/my-sleep-dex') throw Error('private');
    if (typeof token !== 'string' || !/^github_pat_[A-Za-z0-9_]+$/.test(token)) throw Error('auth');

    const api = 'https://api.github.com/repos/' + repo;
    const contents = '/contents/' + filename;
    let repositoryId;

    async function request(path, accept = 'application/vnd.github+json', body) {
      const url = api + path;
      const headers = {Accept:accept, Authorization:'Bearer ' + token, 'X-GitHub-Api-Version':'2022-11-28'};
      const init = {
        method:body ? 'PUT' : 'GET', headers, mode:'cors', credentials:'omit',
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
      if (status === 413) throw Error('tooLarge');
      if (body && [409,412,422].includes(status)) throw Error('conflict');
      if (status === 408 || status >= 500) throw Error('offline');
      if (!response.ok) throw Error('invalid');
      return response;
    }

    // Check the canonical name and current access again for each operation.
    async function checkRepository() {
      const info = await json(await request(''));
      if (typeof info?.full_name !== 'string' || info.full_name.toLowerCase() !== repo.toLowerCase() ||
          info.private !== true || (info.visibility !== undefined && info.visibility !== 'private') ||
          info.permissions?.push !== true || info.archived || info.disabled ||
          (repositoryId !== undefined && repositoryId !== info.id)) throw Error('private');
      repositoryId = info.id;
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

    async function write(version, data, beforeSend) {
      if (filename === 'fieldbook-v1.enc' || !validVersion(version)) throw Error('invalid');
      const message = filename === 'box-v1.enc' ? 'Sync encrypted Box' :
        filename === 'ratings-v1.enc' ? 'Sync encrypted ratings' : 'Sync encrypted progress';
      const body = {message, content:btoa(envelope(data))};
      // Omitting sha asks GitHub to create a new file and fails if it exists.
      if (version !== 0) body.sha = version;
      await checkRepository();
      if (beforeSend) await beforeSend();
      const result = await json(await request(contents, undefined, body));
      if (!isSha(result?.content?.sha)) throw Error('invalid');
      return result.content.sha;
    }

    return Object.freeze({read,readBase,write});
  };
})();
