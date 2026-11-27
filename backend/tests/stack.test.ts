import { describe, it, expect } from 'vitest';
import { ActivityUndoStack, ActivitySnapshot } from '../src/data-structures/Stack.js';

function makeAction(index: number): ActivitySnapshot {
  return {
    id: `act-${index}`,
    hotspotId: `hs-${index}`,
    nodeId: `LWG-0${index}`,
    nodeCode: `LWG-0${index}`,
    nodeName: `Pos ${index}`,
    actorId: 'admin-1',
    actorName: 'Admin',
    actionType: 'STATUS_CHANGE',
    prevStatus: 'aktif',
    newStatus: 'dipadamkan',
    timestamp: new Date().toISOString(),
  };
}

describe('ActivityUndoStack (Pure Linked-Node LIFO Stack + Redo)', () => {
  it('pushes 3 actions, pops 2 (Undo), and redoes 1 in strict LIFO order', () => {
    const stack = new ActivityUndoStack();
    expect(stack.isEmpty()).toBe(true);

    stack.push(makeAction(1));
    stack.push(makeAction(2));
    stack.push(makeAction(3));

    expect(stack.size()).toBe(3);
    expect(stack.peek()?.id).toBe('act-3');

    const undo1 = stack.pop();
    expect(undo1.action?.id).toBe('act-3');
    expect(undo1.metrics.stepCount).toBeGreaterThan(0);

    const undo2 = stack.pop();
    expect(undo2.action?.id).toBe('act-2');
    expect(stack.size()).toBe(1);
    expect(stack.redoSize()).toBe(2);

    const redo1 = stack.redo();
    expect(redo1.action?.id).toBe('act-2');
    expect(stack.size()).toBe(2);
    expect(stack.redoSize()).toBe(1);
    expect(stack.peek()?.id).toBe('act-2');
  });

  it('clears redoStack when a new action is pushed after undo', () => {
    const stack = new ActivityUndoStack();
    stack.push(makeAction(1));
    stack.push(makeAction(2));
    stack.pop();
    expect(stack.canRedo()).toBe(true);

    stack.push(makeAction(3));
    expect(stack.canRedo()).toBe(false);
    expect(stack.redoSize()).toBe(0);
    expect(stack.toArray().map((a) => a.id)).toEqual(['act-3', 'act-1']);
  });

  it('handles pop/redo on empty stack safely and clears properly', () => {
    const stack = new ActivityUndoStack();
    expect(stack.pop().action).toBeNull();
    expect(stack.redo().action).toBeNull();

    stack.push(makeAction(1));
    stack.clear();
    expect(stack.isEmpty()).toBe(true);
    expect(stack.size()).toBe(0);
  });
});
