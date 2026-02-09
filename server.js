const express = require('express');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'secreto_super_seguro';

// Middleware
app.use(bodyParser.json());
app.use(express.static(path.resolve()));

// Archivos de datos
const TAREAS_FILE = path.join(path.resolve(), 'tareas.json');
const USUARIOS_FILE = path.join(path.resolve(), 'usuarios.json');

// Middleware de autenticación
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Token requerido' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Token inválido' });
        }
        req.user = user;
        next();
    });
};

// Middleware de manejo de errores
const errorHandler = (err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Error interno del servidor' });
};

// Funciones auxiliares para manejo de archivos
const leerTareas = async () => {
    try {
        const data = await fs.readFile(TAREAS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        if (error.code === 'ENOENT') {
            await fs.writeFile(TAREAS_FILE, JSON.stringify([]));
            return [];
        }
        throw error;
    }
};

const escribirTareas = async (tareas) => {
    await fs.writeFile(TAREAS_FILE, JSON.stringify(tareas, null, 2));
};

const leerUsuarios = async () => {
    try {
        const data = await fs.readFile(USUARIOS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        if (error.code === 'ENOENT') {
            await fs.writeFile(USUARIOS_FILE, JSON.stringify([]));
            return [];
        }
        throw error;
    }
};

const escribirUsuarios = async (usuarios) => {
    await fs.writeFile(USUARIOS_FILE, JSON.stringify(usuarios, null, 2));
};

// Ruta raíz
app.get('/', (req, res) => {
    res.json({
        mensaje: 'API de Tareas funcionando',
        version: '1.0.0',
        endpoints: ['/register', '/login', '/tareas'],
        actividades: {
            'actividad 1': '/act1',
            'actividad 2': '/act2',
            'actividad 3': '/tareas'
        }
    });
});

// Rutas para acceder a otras actividades
app.get('/act1', (req, res) => {
    res.sendFile(path.join(__dirname, '../../act1 full stack/index.html'));
});

app.get('/act2', (req, res) => {
    res.sendFile(path.join(__dirname, '../../Actividad 2 Full Stack/index.html'));
});

// Servir archivos estáticos de las otras actividades
app.use('/act1-assets', express.static(path.join(__dirname, '../../act1 full stack')));
app.use('/act2-assets', express.static(path.join(__dirname, '../../Actividad 2 Full Stack')));

// Rutas de autenticación
app.post('/register', async (req, res, next) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Usuario y contraseña requeridos' });
        }

        const usuarios = await leerUsuarios();
        const usuarioExistente = usuarios.find(u => u.username === username);

        if (usuarioExistente) {
            return res.status(400).json({ error: 'El usuario ya existe' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const nuevoUsuario = {
            id: Date.now().toString(),
            username,
            password: hashedPassword
        };

        usuarios.push(nuevoUsuario);
        await escribirUsuarios(usuarios);

        res.status(201).json({ message: 'Usuario creado exitosamente' });
    } catch (error) {
        next(error);
    }
});

app.post('/login', async (req, res, next) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Usuario y contraseña requeridos' });
        }

        const usuarios = await leerUsuarios();
        const usuario = usuarios.find(u => u.username === username);

        if (!usuario) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        const passwordValida = await bcrypt.compare(password, usuario.password);

        if (!passwordValida) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        const token = jwt.sign(
            { id: usuario.id, username: usuario.username },
            JWT_SECRET,
            { expiresIn: '1h' }
        );

        res.json({ token });
    } catch (error) {
        next(error);
    }
});

// Rutas de tareas (protegidas)
app.get('/tareas', authenticateToken, async (req, res, next) => {
    try {
        const tareas = await leerTareas();
        res.json(tareas);
    } catch (error) {
        next(error);
    }
});

app.post('/tareas', authenticateToken, async (req, res, next) => {
    try {
        const { titulo, descripcion } = req.body;

        if (!titulo || !descripcion) {
            return res.status(400).json({ error: 'Título y descripción requeridos' });
        }

        const tareas = await leerTareas();
        const nuevaTarea = {
            id: Date.now().toString(),
            titulo,
            descripcion,
            completada: false,
            usuarioId: req.user.id,
            createdAt: new Date().toISOString()
        };

        tareas.push(nuevaTarea);
        await escribirTareas(tareas);

        res.status(201).json(nuevaTarea);
    } catch (error) {
        next(error);
    }
});

app.put('/tareas/:id', authenticateToken, async (req, res, next) => {
    try {
        const { id } = req.params;
        const { titulo, descripcion, completada } = req.body;

        const tareas = await leerTareas();
        const tareaIndex = tareas.findIndex(t => t.id === id && t.usuarioId === req.user.id);

        if (tareaIndex === -1) {
            return res.status(404).json({ error: 'Tarea no encontrada' });
        }

        const tareaActualizada = {
            ...tareas[tareaIndex],
            ...(titulo && { titulo }),
            ...(descripcion && { descripcion }),
            ...(completada !== undefined && { completada }),
            updatedAt: new Date().toISOString()
        };

        tareas[tareaIndex] = tareaActualizada;
        await escribirTareas(tareas);

        res.json(tareaActualizada);
    } catch (error) {
        next(error);
    }
});

app.delete('/tareas/:id', authenticateToken, async (req, res, next) => {
    try {
        const { id } = req.params;

        const tareas = await leerTareas();
        const tareaIndex = tareas.findIndex(t => t.id === id && t.usuarioId === req.user.id);

        if (tareaIndex === -1) {
            return res.status(404).json({ error: 'Tarea no encontrada' });
        }

        tareas.splice(tareaIndex, 1);
        await escribirTareas(tareas);

        res.json({ message: 'Tarea eliminada exitosamente' });
    } catch (error) {
        next(error);
    }
});

// Middleware de manejo de errores al final
app.use(errorHandler);

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
