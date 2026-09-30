import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { createViewer } from './engine/scene';

createViewer(document.getElementById('stage')!);
