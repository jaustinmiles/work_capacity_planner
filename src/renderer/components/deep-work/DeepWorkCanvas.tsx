/**
 * DeepWorkCanvas — ReactFlow canvas wrapper for the Deep Work Board.
 *
 * Handles:
 * - Custom node/edge type registration
 * - Double-click to create nodes (inline text input)
 * - Connection handling (drag from handles)
 * - Viewport persistence (zoom/pan saved on change)
 * - Node drag → position persistence (debounced)
 */

import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import ReactFlow, {
  Controls,
  Background,
  MiniMap,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
} from 'reactflow'
import type { Node, Edge, Connection, NodeDragHandler, ReactFlowInstance } from 'reactflow'
import { GraphNodeType, GraphEdgeType } from '@shared/enums'
import { useDeepWorkBoardStore } from '../../store/useDeepWorkBoardStore'
import { DeepWorkTaskNode } from './nodes/DeepWorkTaskNode'
import type { DeepWorkTaskNodeData } from './nodes/DeepWorkTaskNode'
import { DeepWorkConnectionLine, DeepWorkEdgeMarkers } from './edges/DeepWorkConnectionLine'
import type { DeepWorkConnectionLineData } from './edges/DeepWorkConnectionLine'
import { NodeQuickCreate } from './NodeQuickCreate'
import { RadialTypePicker } from './RadialTypePicker'
import { useSortedUserTaskTypes } from '../../store/useUserTaskTypeStore'
import { useTaskStore } from '../../store/useTaskStore'
import { logger } from '@/logger'

import 'reactflow/dist/style.css'
import { ThemeColor } from '../../theme/theme-tokens'

// =============================================================================
// Types
// =============================================================================

interface TypePickerState {
  nodeId: string
  taskId: string
  flowPosition: { x: number; y: number }
}

// =============================================================================
// Component
// =============================================================================

interface DeepWorkCanvasProps {
  /** Callback when a connection is drawn between two nodes */
  onConnect?: (sourceNodeId: string, targetNodeId: string) => void
  /** Callback when edges are deleted (via Delete key or backspace) */
  onDisconnect?: (sourceNodeId: string, targetNodeId: string) => void
}

export function DeepWorkCanvas({ onConnect, onDisconnect }: DeepWorkCanvasProps) {
  const activeBoard = useDeepWorkBoardStore((s) => s.activeBoard)
  const storeNodes = useDeepWorkBoardStore((s) => s.nodes)
  const storeEdges = useDeepWorkBoardStore((s) => s.edges)
  const moveNode = useDeepWorkBoardStore((s) => s.moveNode)
  const moveNodes = useDeepWorkBoardStore((s) => s.moveNodes)
  const addNode = useDeepWorkBoardStore((s) => s.addNode)
  const connectNodes = useDeepWorkBoardStore((s) => s.connectNodes)
  const saveViewport = useDeepWorkBoardStore((s) => s.saveViewport)
  const refreshNodes = useDeepWorkBoardStore((s) => s.refreshNodes)

  const updateTask = useTaskStore((s) => s.updateTask)
  const userTypes = useSortedUserTaskTypes()

  const [quickCreatePos, setQuickCreatePos] = useState<{ x: number; y: number } | null>(null)
  const [typePickerState, setTypePickerState] = useState<TypePickerState | null>(null)
  // Set when an edge drag ends on the empty pane. Captures which node and
  // which side initiated the drag so we can auto-wire after the user names
  // the new node via NodeQuickCreate.
  const [pendingConnection, setPendingConnection] = useState<{
    sourceNodeId: string
    handleType: 'source' | 'target'
  } | null>(null)
  // Refs because onConnectEnd needs synchronous access; React state updates
  // wouldn't be committed in time within the same drag gesture.
  const connectingNodeIdRef = useRef<string | null>(null)
  const connectingHandleTypeRef = useRef<'source' | 'target' | null>(null)
  const reactFlowInstanceRef = useRef<ReactFlowInstance | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Node/edge types — memoized for stable references (matches EndeavorGraphView pattern)
  const nodeTypes = useMemo(() => ({
    [GraphNodeType.DeepWorkTask]: DeepWorkTaskNode,
    [GraphNodeType.DeepWorkStep]: DeepWorkTaskNode,
  }), [])

  const edgeTypes = useMemo(() => ({
    [GraphEdgeType.DeepWorkDependency]: DeepWorkConnectionLine,
  }), [])

  // Debug: log mount/unmount and container dimensions
  useEffect(() => {
    const container = containerRef.current
    if (container) {
      const rect = container.getBoundingClientRect()
      logger.ui.info('DeepWorkCanvas mounted', {
        containerWidth: rect.width,
        containerHeight: rect.height,
        activeBoardId: activeBoard?.id ?? null,
      }, 'dwb-canvas-mount')
    } else {
      logger.ui.info('DeepWorkCanvas mounted (no container ref)', {}, 'dwb-canvas-mount')
    }
    return () => {
      logger.ui.info('DeepWorkCanvas unmounting', {}, 'dwb-canvas-unmount')
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Convert store nodes to ReactFlow nodes
  const rfNodes: Node<DeepWorkTaskNodeData>[] = useMemo(() => {
    return Array.from(storeNodes.values()).map((node) => ({
      id: node.id,
      type: node.stepId ? GraphNodeType.DeepWorkStep : GraphNodeType.DeepWorkTask,
      position: { x: node.positionX, y: node.positionY },
      data: { nodeWithData: node },
    }))
  }, [storeNodes])

  // Convert store edges to ReactFlow edges
  const rfEdges: Edge<DeepWorkConnectionLineData>[] = useMemo(() => {
    return storeEdges.map((edge) => ({
      id: edge.id,
      source: edge.sourceNodeId,
      target: edge.targetNodeId,
      type: GraphEdgeType.DeepWorkDependency,
      data: { edgeType: edge.edgeType },
    }))
  }, [storeEdges])

  // ReactFlow state hooks (kept in sync with store)
  const [nodes, setNodes, onNodesChange] = useNodesState(rfNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(rfEdges)

  // Sync store → ReactFlow state via useEffect (NOT useMemo — setNodes is a side effect)
  useEffect(() => {
    setNodes(rfNodes)
    logger.ui.info('DeepWorkCanvas synced nodes', { count: rfNodes.length }, 'dwb-canvas-sync-nodes')
  }, [rfNodes, setNodes])

  useEffect(() => {
    setEdges(rfEdges)
    logger.ui.info('DeepWorkCanvas synced edges', { count: rfEdges.length }, 'dwb-canvas-sync-edges')
  }, [rfEdges, setEdges])

  // Handle node drag stop → persist position
  const handleNodeDragStop: NodeDragHandler = useCallback((_event, node, draggedNodes) => {
    if (draggedNodes.length > 1) {
      // Multi-node drag
      moveNodes(draggedNodes.map((n) => ({
        nodeId: n.id,
        position: { x: n.position.x, y: n.position.y },
      })))
    } else {
      moveNode(node.id, { x: node.position.x, y: node.position.y })
    }
  }, [moveNode, moveNodes])

  // Handle viewport change → persist zoom/pan
  const handleMoveEnd = useCallback((_event: MouseEvent | TouchEvent, viewport: { x: number; y: number; zoom: number }) => {
    saveViewport(viewport.zoom, viewport.x, viewport.y)
  }, [saveViewport])

  // Handle double-click on canvas → show quick create input
  const handlePaneDoubleClick = useCallback((event: React.MouseEvent) => {
    const target = event.target as HTMLElement
    // Only trigger on the ReactFlow pane background, not on nodes
    const isPane = target.classList.contains('react-flow__pane') ||
      target.classList.contains('react-flow__background')
    if (!isPane) return

    const rfInstance = reactFlowInstanceRef.current
    if (!rfInstance) return

    // Convert screen coordinates to flow coordinates
    const position = rfInstance.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    })

    setQuickCreatePos(position)
  }, [])

  // Handle quick-create confirm → create node, optionally auto-wire a pending
  // edge from the originating port, then show type picker.
  const handleQuickCreateConfirm = useCallback(async (name: string) => {
    if (!quickCreatePos) return
    const pos = quickCreatePos
    const pending = pendingConnection
    setQuickCreatePos(null)
    setPendingConnection(null)
    setTypePickerState(null)
    try {
      const node = await addNode(pos, name)

      // Auto-wire the edge if this node came from an edge-drop on the pane.
      // handleType=source: drag started from a source handle (Right/Bottom),
      //   so the originating node is the source → new node is the target.
      // handleType=target: drag started from a target handle (Left/Top),
      //   so the new node is the predecessor → originating is the target.
      if (pending) {
        try {
          if (pending.handleType === 'source') {
            await connectNodes(pending.sourceNodeId, node.id)
          } else {
            await connectNodes(node.id, pending.sourceNodeId)
          }
        } catch (err) {
          logger.ui.error('Failed to auto-wire edge after node create', {
            error: err instanceof Error ? err.message : String(err),
            sourceNodeId: pending.sourceNodeId,
            handleType: pending.handleType,
            newNodeId: node.id,
          }, 'dwb-edge-drop-connect-error')
        }
      }

      if (node.task && userTypes.length > 1) {
        setTypePickerState({
          nodeId: node.id,
          taskId: node.task.id,
          flowPosition: pos,
        })
      }
    } catch (error) {
      logger.ui.error('Failed to create node', {
        error: error instanceof Error ? error.message : String(error),
      }, 'dwb-quick-create-error')
    }
  }, [quickCreatePos, pendingConnection, addNode, connectNodes, userTypes.length])

  // Handle quick-create cancel — also discard any pending edge connection.
  const handleQuickCreateCancel = useCallback(() => {
    setQuickCreatePos(null)
    setPendingConnection(null)
  }, [])

  // Edge-drop-to-create — capture which node and side the drag started from.
  const handleConnectStart = useCallback((
    _event: React.MouseEvent | React.TouchEvent,
    params: { nodeId: string | null; handleId: string | null; handleType: 'source' | 'target' | null },
  ) => {
    connectingNodeIdRef.current = params.nodeId
    connectingHandleTypeRef.current = params.handleType
  }, [])

  // Edge-drop-to-create — if the drag ends on the empty pane (rather than on
  // another handle), open NodeQuickCreate at the drop position and remember
  // the pending edge to wire up after the new node is named.
  const handleConnectEnd = useCallback((event: MouseEvent | TouchEvent) => {
    const nodeId = connectingNodeIdRef.current
    const handleType = connectingHandleTypeRef.current
    connectingNodeIdRef.current = null
    connectingHandleTypeRef.current = null
    if (!nodeId || !handleType) return

    const target = event.target as HTMLElement | null
    if (!target) return
    const isPane = target.classList.contains('react-flow__pane') ||
      target.classList.contains('react-flow__background')
    if (!isPane) return

    const clientX = 'clientX' in event ? event.clientX : event.changedTouches[0]?.clientX
    const clientY = 'clientY' in event ? event.clientY : event.changedTouches[0]?.clientY
    if (clientX === undefined || clientY === undefined) return

    const rfInstance = reactFlowInstanceRef.current
    if (!rfInstance) return

    const position = rfInstance.screenToFlowPosition({ x: clientX, y: clientY })
    setQuickCreatePos(position)
    setPendingConnection({ sourceNodeId: nodeId, handleType })
  }, [])

  // Handle type picker selection → update task type, refresh nodes
  const handleTypePickerSelect = useCallback(async (typeId: string): Promise<void> => {
    if (!typePickerState) return
    try {
      await updateTask(typePickerState.taskId, { type: typeId })
      await refreshNodes()
    } catch (error) {
      logger.ui.error('Failed to update node type', {
        error: error instanceof Error ? error.message : String(error),
        taskId: typePickerState.taskId,
        typeId,
      }, 'dwb-type-picker-error')
    } finally {
      setTypePickerState(null)
    }
  }, [typePickerState, updateTask, refreshNodes])

  // Handle type picker dismiss
  const handleTypePickerDismiss = useCallback((): void => {
    setTypePickerState(null)
  }, [])

  // Handle edge connection
  const handleConnect = useCallback((connection: Connection) => {
    if (connection.source && connection.target && onConnect) {
      onConnect(connection.source, connection.target)
    }
  }, [onConnect])

  // Handle edge deletion (Delete key on selected edge)
  const handleEdgesDelete = useCallback((deletedEdges: Edge[]) => {
    if (!onDisconnect) return
    for (const edge of deletedEdges) {
      onDisconnect(edge.source, edge.target)
    }
  }, [onDisconnect])

  // Default viewport from saved board state
  const defaultViewport = useMemo(() => {
    if (!activeBoard) return { x: 0, y: 0, zoom: 1 }
    return { x: activeBoard.panX, y: activeBoard.panY, zoom: activeBoard.zoom }
  }, [activeBoard])

  // ReactFlow init handler — log when canvas is ready
  const handleInit = useCallback((instance: ReactFlowInstance) => {
    reactFlowInstanceRef.current = instance
    const container = containerRef.current
    const rect = container?.getBoundingClientRect()
    logger.ui.info('ReactFlow initialized', {
      containerWidth: rect?.width ?? 0,
      containerHeight: rect?.height ?? 0,
      nodeCount: nodes.length,
      edgeCount: edges.length,
    }, 'dwb-reactflow-init')
  }, [nodes.length, edges.length])

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%' }} onDoubleClick={handlePaneDoubleClick}>
      <DeepWorkEdgeMarkers />
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onEdgesDelete={handleEdgesDelete}
        onMoveEnd={handleMoveEnd}
        onPaneClick={() => { setQuickCreatePos(null); setTypePickerState(null) }}
        onInit={handleInit}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultViewport={defaultViewport}
        fitView
        deleteKeyCode={['Delete', 'Backspace']}
        multiSelectionKeyCode="Shift"
        selectionOnDrag
        panOnScroll
        snapToGrid
        snapGrid={[15, 15]}
        zoomOnDoubleClick={false}
        minZoom={0.2}
        maxZoom={4}
        proOptions={{ hideAttribution: true }}
      >
        <Controls position="bottom-left" showInteractive={false} />
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color={ThemeColor.Border} />
        <MiniMap
          nodeStrokeWidth={3}
          nodeColor={(node) => {
            const data = node.data as DeepWorkTaskNodeData | undefined
            if (data?.nodeWithData?.task?.completed || data?.nodeWithData?.step?.status === 'completed') {
              return ThemeColor.BorderStrong
            }
            return ThemeColor.Primary
          }}
          style={{ borderRadius: 8 }}
        />
      </ReactFlow>

      {/* Quick-create overlay (screen-space, positioned via ReactFlow's screenToFlowPosition inverse) */}
      {quickCreatePos && reactFlowInstanceRef.current && (
        <NodeQuickCreate
          position={reactFlowInstanceRef.current.flowToScreenPosition(quickCreatePos)}
          onConfirm={handleQuickCreateConfirm}
          onCancel={handleQuickCreateCancel}
        />
      )}

      {/* Radial type picker overlay (shown after node creation for quick type assignment) */}
      {typePickerState && reactFlowInstanceRef.current && (
        <RadialTypePicker
          position={reactFlowInstanceRef.current.flowToScreenPosition(typePickerState.flowPosition)}
          currentTypeId={storeNodes.get(typePickerState.nodeId)?.task?.type ?? ''}
          onSelect={handleTypePickerSelect}
          onDismiss={handleTypePickerDismiss}
        />
      )}
    </div>
  )
}
