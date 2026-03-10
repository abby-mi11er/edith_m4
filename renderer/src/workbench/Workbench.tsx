import { useState } from 'react'
import { Layout, Model, TabNode, type IJsonModel } from 'flexlayout-react'
import 'flexlayout-react/style/dark.css'

import { ChatPanel } from '../panels/ChatPanel'
import { InspectorPanel } from '../panels/InspectorPanel'
import GraphPanel from '../panels/GraphPanel'
import NotesPanel from '../panels/NotesPanel'
import MapPanel from '../panels/MapPanel'

const defaultLayout: IJsonModel = {
    global: {
        tabEnableFloat: true,
        tabSetEnableMaximize: true,
        tabSetEnableDrop: true,
        tabSetEnableDrag: true,
        tabSetEnableDivide: true,
        borderBarSize: 28,
        tabSetHeaderHeight: 28,
        tabSetTabStripHeight: 28,
        splitterSize: 4,
        splitterExtra: 4,
    },
    layout: {
        type: 'row',
        weight: 100,
        children: [
            {
                type: 'tabset',
                weight: 65,
                selected: 0,
                children: [
                    { type: 'tab', name: 'Chat', component: 'chat', enableClose: false },
                    { type: 'tab', name: 'Graph', component: 'graph' },
                    { type: 'tab', name: 'Notes', component: 'notes' },
                    { type: 'tab', name: 'Map', component: 'map' },
                ],
            },
            {
                type: 'tabset',
                weight: 35,
                children: [
                    { type: 'tab', name: 'Inspector', component: 'inspector', enableClose: false },
                ],
            },
        ],
    },
}

const componentMap: Record<string, React.FC> = {
    chat: ChatPanel,
    inspector: InspectorPanel,
    graph: GraphPanel,
    notes: NotesPanel,
    map: MapPanel,
}

export function Workbench() {
    const [model] = useState(() => Model.fromJson(defaultLayout))

    const factory = (node: TabNode) => {
        const componentName = node.getComponent()
        if (!componentName) return <div />
        const Component = componentMap[componentName]
        return Component ? <Component /> : <div className="panel-placeholder"><div>Unknown: {componentName}</div></div>
    }

    return (
        <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
            <Layout
                model={model}
                factory={factory}
            />
        </div>
    )
}

