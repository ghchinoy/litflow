import {describe, it, expect, vi} from 'vitest';
import {LitFlowRunner} from './lit-flow-runner.js';
import {createFileSystem} from './engine/file-system/index.js';
import {GraphDescriptor} from '@breadboard-ai/types';

describe('LitFlowRunner (Real Engine)', () => {
  it('should run a simple noop graph', async () => {
    const graph: GraphDescriptor = {
      title: 'Noop Graph',
      nodes: [
        {id: 'node1', type: 'echo', configuration: {text: 'hello'}},
        {id: 'node2', type: 'echo'},
      ],
      edges: [{from: 'node1', to: 'node2', out: 'text', in: 'text'}],
    };

    const runner = new LitFlowRunner(graph);

    const nodeStartSpy = vi.fn((id) => console.log('Test: nodestart', id));
    runner.addEventListener('nodestart', (e: any) => {
      nodeStartSpy(e.detail.data.node.id);
    });

    runner.addEventListener('nodeend', (e: any) => {
      console.log('Test: nodeend', e.detail.data.node.id);
    });

    const endSpy = vi.fn(() => console.log('Test: end'));
    const runComplete = new Promise<void>((resolve) => {
      runner.addEventListener('end', () => {
        endSpy();
        resolve();
      });
    });

    runner.run();
    await runComplete;

    expect(nodeStartSpy).toHaveBeenCalledWith('node1');
    expect(nodeStartSpy).toHaveBeenCalledWith('node2');
    expect(endSpy).toHaveBeenCalled();
  });
});

describe('Breadboard FileSystemImpl.write hardening', () => {
  function makeMockLocal() {
    return {
      read: vi.fn(async () => [{parts: [{text: 'persisted'}]}]),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
      copy: vi.fn(async () => undefined),
      move: vi.fn(async () => undefined),
      append: vi.fn(async () => undefined),
      query: vi.fn(async () => []),
      onEndRun: vi.fn(async () => undefined),
    } as any;
  }

  it('rejects moving read-only /assets sources', async () => {
    const local = makeMockLocal();
    const fs = createFileSystem({
      local,
      mnt: makeMockLocal(),
      env: [{path: '/env/vars', data: [{parts: [{text: 'v'}]}]}],
    } as any);
    const res = await fs.write({
      path: '/tmp/out',
      source: '/assets/readonly.txt',
      move: true,
    });
    expect(res && '$error' in res).toBe(true);
    expect(local.delete).not.toHaveBeenCalled();
  });

  it('copies persistent file to /tmp without deleting original unless move is true', async () => {
    const local = makeMockLocal();
    const fs = createFileSystem({
      local,
      mnt: makeMockLocal(),
      env: [],
    } as any);

    const copyRes = await fs.write({
      path: '/tmp/copied.txt',
      source: '/local/source.txt',
      move: false,
    });
    expect(copyRes).toBeUndefined();
    expect(local.delete).not.toHaveBeenCalled();

    const moveRes = await fs.write({
      path: '/tmp/moved.txt',
      source: '/local/source.txt',
      move: true,
    });
    expect(moveRes).toBeUndefined();
    expect(local.delete).toHaveBeenCalledTimes(1);
  });
});
