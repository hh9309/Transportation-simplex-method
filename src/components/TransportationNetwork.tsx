import React, { useState, useMemo } from "react";
import * as d3 from "d3";
import { ArrowRight, Info, AlertTriangle } from "lucide-react";

interface TransportationNetworkProps {
  optimalAllocation: number[][];
  balancedSupplyNames: string[];
  balancedDemandNames: string[];
  balancedCosts: number[][];
  balancedSupply: number[];
  balancedDemand: number[];
  dummySourceAdded: boolean;
  dummyDestinationAdded: boolean;
}

interface HoveredLink {
  sourceIdx: number;
  destIdx: number;
  qty: number;
  cost: number;
  totalCost: number;
  sourceName: string;
  destName: string;
}

export const TransportationNetwork: React.FC<TransportationNetworkProps> = ({
  optimalAllocation,
  balancedSupplyNames,
  balancedDemandNames,
  balancedCosts,
  balancedSupply,
  balancedDemand,
  dummySourceAdded,
  dummyDestinationAdded,
}) => {
  const [hoveredLink, setHoveredLink] = useState<HoveredLink | null>(null);
  const [hoveredNode, setHoveredNode] = useState<{ type: "supply" | "demand"; index: number } | null>(null);

  // SVG dimensions
  const width = 760;
  const height = 420;

  // Compute node positions
  const nodes = useMemo(() => {
    const supplyCount = balancedSupplyNames.length;
    const demandCount = balancedDemandNames.length;

    const x1 = 140; // Left margin for supply
    const x2 = width - 140; // Right margin for demand

    const supplyNodes = balancedSupplyNames.map((name, idx) => {
      const isDummy = dummySourceAdded && idx === supplyCount - 1;
      const y = supplyCount === 1 
        ? height / 2 
        : 50 + (idx * (height - 100)) / (supplyCount - 1);
      return { id: `s-${idx}`, type: "supply" as const, index: idx, name, x: x1, y, isDummy, totalVal: balancedSupply[idx] };
    });

    const demandNodes = balancedDemandNames.map((name, idx) => {
      const isDummy = dummyDestinationAdded && idx === demandCount - 1;
      const y = demandCount === 1 
        ? height / 2 
        : 50 + (idx * (height - 100)) / (demandCount - 1);
      return { id: `d-${idx}`, type: "demand" as const, index: idx, name, x: x2, y, isDummy, totalVal: balancedDemand[idx] };
    });

    return { supplyNodes, demandNodes };
  }, [balancedSupplyNames, balancedDemandNames, balancedSupply, balancedDemand, dummySourceAdded, dummyDestinationAdded, height, width]);

  // Extract all active flows (links)
  const links = useMemo(() => {
    const activeLinks: Array<{
      source: typeof nodes.supplyNodes[0];
      target: typeof nodes.demandNodes[0];
      qty: number;
      cost: number;
      totalCost: number;
      id: string;
    }> = [];

    optimalAllocation.forEach((row, rIdx) => {
      row.forEach((qty, cIdx) => {
        if (qty > 0) {
          const sourceNode = nodes.supplyNodes[rIdx];
          const targetNode = nodes.demandNodes[cIdx];
          const cost = balancedCosts[rIdx]?.[cIdx] ?? 0;
          if (sourceNode && targetNode) {
            activeLinks.push({
              source: sourceNode,
              target: targetNode,
              qty,
              cost,
              totalCost: qty * cost,
              id: `link-${rIdx}-${cIdx}`,
            });
          }
        }
      });
    });

    return activeLinks;
  }, [optimalAllocation, nodes, balancedCosts]);

  // Max quantity for width scaling
  const maxQty = useMemo(() => {
    const qtys = links.map((l) => l.qty);
    return qtys.length > 0 ? d3.max(qtys) || 100 : 100;
  }, [links]);

  // D3 scale for stroke width
  const strokeWidthScale = useMemo(() => {
    return d3.scaleLinear().domain([0, maxQty]).range([2, 14]);
  }, [maxQty]);

  return (
    <div className="bg-white p-6 rounded-2xl border border-[#EBEBE6] shadow-sm relative">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <span className="w-2 h-2 bg-[#5F7464] rounded-full"></span>
            D3 物理网络流向拓扑图
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            连线宽度与实际运量呈正比，支持鼠标悬停查看流向详情。虚拟节点的运价为 ¥0。
          </p>
        </div>
        
        {/* Simple Legend */}
        <div className="flex items-center gap-4 text-[10px] text-slate-500">
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-[#EAF0EC] border border-[#5F7464]"></span>
            <span>产地 (供应)</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-[#EEF2FF] border border-[#6366F1]"></span>
            <span>销地 (需求)</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-3.5 h-3 border-t-2 border-dashed border-slate-300 inline-block"></span>
            <span>虚拟节点/流向</span>
          </div>
        </div>
      </div>

      <div className="relative overflow-x-auto">
        <svg
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="mx-auto select-none overflow-visible"
          style={{ maxWidth: "100%", height: "auto" }}
        >
          {/* Gradients definitions for beautiful flows */}
          <defs>
            {links.map((link) => {
              const gradId = `grad-${link.id}`;
              const isDummyFlow = link.source.isDummy || link.target.isDummy;
              return (
                <linearGradient key={gradId} id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop 
                    offset="0%" 
                    stopColor={link.source.isDummy ? "#CBD5E1" : "#5F7464"} 
                    stopOpacity={isDummyFlow ? 0.4 : 0.85} 
                  />
                  <stop 
                    offset="100%" 
                    stopColor={link.target.isDummy ? "#CBD5E1" : "#6366F1"} 
                    stopOpacity={isDummyFlow ? 0.4 : 0.85} 
                  />
                </linearGradient>
              );
            })}
          </defs>

          {/* Links Layer */}
          <g>
            {links.map((link) => {
              const dx = (link.target.x - link.source.x) / 2;
              const pathStr = `M ${link.source.x} ${link.source.y} C ${link.source.x + dx} ${link.source.y}, ${link.target.x - dx} ${link.target.y}, ${link.target.x} ${link.target.y}`;
              
              const isLinkHovered = hoveredLink?.sourceIdx === link.source.index && hoveredLink?.destIdx === link.target.index;
              const isDimmed = (hoveredLink && !isLinkHovered) || 
                (hoveredNode && !(
                  (hoveredNode.type === "supply" && hoveredNode.index === link.source.index) ||
                  (hoveredNode.type === "demand" && hoveredNode.index === link.target.index)
                ));

              const isDummyFlow = link.source.isDummy || link.target.isDummy;
              const strokeWidth = strokeWidthScale(link.qty);

              return (
                <g key={link.id}>
                  {/* Outer glow/hover line for larger target */}
                  <path
                    d={pathStr}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={Math.max(16, strokeWidth + 8)}
                    className="cursor-pointer"
                    onMouseEnter={() => {
                      setHoveredLink({
                        sourceIdx: link.source.index,
                        destIdx: link.target.index,
                        qty: link.qty,
                        cost: link.cost,
                        totalCost: link.totalCost,
                        sourceName: link.source.name,
                        destName: link.target.name,
                      });
                    }}
                    onMouseLeave={() => setHoveredLink(null)}
                  />

                  {/* Rendered path */}
                  <path
                    d={pathStr}
                    fill="none"
                    stroke={`url(#grad-${link.id})`}
                    strokeWidth={strokeWidth}
                    strokeDasharray={isDummyFlow ? "4,4" : undefined}
                    className="transition-opacity duration-300 pointer-events-none"
                    style={{
                      opacity: isDimmed ? 0.12 : isLinkHovered ? 1.0 : 0.65,
                    }}
                  />

                  {/* Midpoint Label Badge */}
                  {!isDimmed && (link.qty > maxQty * 0.1 || isLinkHovered) && (
                    <g transform={`translate(${(link.source.x + link.target.x) / 2}, ${(link.source.y + link.target.y) / 2})`}>
                      <rect
                        x="-26"
                        y="-10"
                        width="52"
                        height="20"
                        rx="10"
                        fill="white"
                        stroke={isLinkHovered ? "#5F7464" : "#ECEBE4"}
                        strokeWidth="1.5"
                        className="shadow-sm"
                      />
                      <text
                        dy="4"
                        textAnchor="middle"
                        className="text-[9px] font-mono font-black text-slate-800"
                      >
                        {link.qty}t
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* Nodes Layer: Left (Supply) */}
          <g>
            {nodes.supplyNodes.map((node) => {
              const isDimmed = (hoveredNode && (hoveredNode.type !== "supply" || hoveredNode.index !== node.index)) ||
                (hoveredLink && hoveredLink.sourceName !== node.name);
              
              return (
                <g 
                  key={node.id} 
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredNode({ type: "supply", index: node.index })}
                  onMouseLeave={() => setHoveredNode(null)}
                  style={{ opacity: isDimmed ? 0.35 : 1, transition: "opacity 0.3s" }}
                >
                  <circle
                    r="16"
                    fill={node.isDummy ? "#F8FAFC" : "#EAF0EC"}
                    stroke={node.isDummy ? "#94A3B8" : "#5F7464"}
                    strokeWidth="2.5"
                    strokeDasharray={node.isDummy ? "3,3" : undefined}
                    className="transition-all duration-300 hover:scale-110 shadow-sm"
                  />
                  <text
                    dy="4"
                    textAnchor="middle"
                    className="text-[10px] font-mono font-extrabold text-slate-700 pointer-events-none"
                  >
                    S{node.index + 1}
                  </text>
                  
                  {/* Supply Name Label (Left of Node) */}
                  <text
                    x="-24"
                    dy="4"
                    textAnchor="end"
                    className={`text-xs font-extrabold ${node.isDummy ? "text-slate-400 italic font-normal" : "text-slate-800"}`}
                  >
                    {node.name}
                  </text>

                  {/* Supply Capacity Label below name */}
                  <text
                    x="-24"
                    dy="16"
                    textAnchor="end"
                    className="text-[9px] font-mono font-bold text-slate-400"
                  >
                    供应: {node.totalVal}吨
                  </text>
                </g>
              );
            })}
          </g>

          {/* Nodes Layer: Right (Demand) */}
          <g>
            {nodes.demandNodes.map((node) => {
              const isDimmed = (hoveredNode && (hoveredNode.type !== "demand" || hoveredNode.index !== node.index)) ||
                (hoveredLink && hoveredLink.destName !== node.name);

              return (
                <g 
                  key={node.id} 
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredNode({ type: "demand", index: node.index })}
                  onMouseLeave={() => setHoveredNode(null)}
                  style={{ opacity: isDimmed ? 0.35 : 1, transition: "opacity 0.3s" }}
                >
                  <circle
                    r="16"
                    fill={node.isDummy ? "#F8FAFC" : "#EEF2FF"}
                    stroke={node.isDummy ? "#94A3B8" : "#6366F1"}
                    strokeWidth="2.5"
                    strokeDasharray={node.isDummy ? "3,3" : undefined}
                    className="transition-all duration-300 hover:scale-110 shadow-sm"
                  />
                  <text
                    dy="4"
                    textAnchor="middle"
                    className="text-[10px] font-mono font-extrabold text-slate-700 pointer-events-none"
                  >
                    D{node.index + 1}
                  </text>

                  {/* Demand Name Label (Right of Node) */}
                  <text
                    x="24"
                    dy="4"
                    textAnchor="start"
                    className={`text-xs font-extrabold ${node.isDummy ? "text-slate-400 italic font-normal" : "text-slate-800"}`}
                  >
                    {node.name}
                  </text>

                  {/* Demand Capacity Label below name */}
                  <text
                    x="24"
                    dy="16"
                    textAnchor="start"
                    className="text-[9px] font-mono font-bold text-slate-400"
                  >
                    需求: {node.totalVal}吨
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Floating Link details if hovered */}
      <div className="mt-4 min-h-[46px] border border-[#ECEBE4] bg-[#FAF8F5] p-3 rounded-xl flex items-center justify-between text-xs transition-all">
        {hoveredLink ? (
          <div className="flex items-center gap-3 w-full">
            <span className="flex items-center gap-1 font-bold text-[#5F7464] bg-white border border-[#E0DDD5] px-2 py-1 rounded shadow-xs">
              {hoveredLink.sourceName}
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              {hoveredLink.destName}
            </span>
            <div className="flex-1 flex justify-end gap-6 font-mono text-slate-700">
              <div>
                运量: <strong className="text-slate-900 text-sm font-extrabold">{hoveredLink.qty}</strong> 吨
              </div>
              <div>
                单价: <strong className="text-slate-900 text-sm font-extrabold">¥{hoveredLink.cost}</strong>/吨
              </div>
              <div className="text-[#5F7464] font-bold">
                合计: <strong className="text-sm font-black text-[#5F7464]">¥{hoveredLink.totalCost.toLocaleString()}</strong>
              </div>
            </div>
          </div>
        ) : hoveredNode ? (
          <div className="flex items-center gap-2 text-slate-600 font-sans">
            <Info className="w-4 h-4 text-[#5F7464] shrink-0" />
            <span>
              正在查看 {hoveredNode.type === "supply" ? "产地" : "销地"} : 
              <strong className="text-slate-800 ml-1">
                {hoveredNode.type === "supply" ? balancedSupplyNames[hoveredNode.index] : balancedDemandNames[hoveredNode.index]}
              </strong>
              ，总流转数量为 
              <strong className="text-slate-800 ml-1 font-mono">
                {hoveredNode.type === "supply" ? balancedSupply[hoveredNode.index] : balancedDemand[hoveredNode.index]} 吨
              </strong>。
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-slate-400 italic">
            <Info className="w-4 h-4 text-slate-300" />
            <span>将鼠标悬停在流向连线或节点上，查看详细的供需运输链路与流转量</span>
          </div>
        )}
      </div>
    </div>
  );
};
